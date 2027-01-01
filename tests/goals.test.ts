import { describeReached } from '@/components/journal/entry-actions';
import { crossed, noCounter } from '@/domain/journal/counter';
import {
  canStartOver,
  checklistOf,
  describeChecklist,
  relatedOpenEntries,
  placeIdsOf,
  sortEntries,
} from '@/domain/journal/entry';
import { buildRecap } from '@/domain/sessions/recap';
import { ValidationError } from '@/domain/basics/errors';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

const spiders = { ...noCounter, count: 17, unit: 'gold spiders' };
const back = { id: null, at: 20, text: 'Return to Spider Faces' };

async function start() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Test Quest' });
  const texts = async () => (await journal.entries.list(gameId)).map(({ text }) => text).sort();
  return { journal, gameId, texts, entries: journal.entries };
}

describe('reminders at a count', () => {
  it('speaks up once when an edit goes from 17 past 20, and undo takes all of it back', async () => {
    const { gameId, texts, entries } = await start();
    const goal = await entries.add({
      gameId,
      kind: 'todo',
      text: 'Kill gold spiders',
      counter: spiders,
      reminders: [back],
      place: 'Village',
    });
    expect(buildRecap([], [goal]).sections[0].lines[0].count).toBe('17 gold spiders, 3 more to reach 20');

    const after = await entries.edit(goal.id, { ...goal, counter: { ...spiders, count: 21, target: 100 } });
    expect(describeReached(goal, after)).toBe(
      'You reached 20. Added “Return to Spider Faces” to your to-dos',
    );
    const added = (await entries.list(gameId)).find(({ text }) => text === back.text)!;
    expect(added).toMatchObject({ place: 'Village', pinned: true, sourceId: goal.id, doneAt: null });

    // A correction and going past it again stays quiet.
    await entries.addToCount(goal.id, -4);
    const again = await entries.addToCount(goal.id, 5);
    expect(describeReached(again.before, again.after)).toBeNull();
    expect(await texts()).toEqual(['Kill gold spiders', 'Return to Spider Faces']);

    // The follow-up is a to-do of its own.
    await entries.setDone(added.id, true);
    expect((await entries.find(goal.id))?.doneAt).toBeNull();

    await entries.putBack(goal.id, goal);
    expect(await entries.find(goal.id)).toMatchObject({
      counter: spiders,
      reminders: [{ at: 20, reachedAt: null }],
    });
    expect(await texts()).toEqual(['Kill gold spiders']);
  });

  it('groups several, and only repeats one that was set again', async () => {
    const { gameId, entries } = await start();
    const goal = await entries.add({
      gameId,
      kind: 'todo',
      text: 'Masks',
      counter: { ...noCounter, count: 1 },
      reminders: [
        { id: null, at: 3, text: null },
        { id: null, at: 5, text: null },
      ],
    });
    const { before, after } = await entries.addToCount(goal.id, 9);
    expect(describeReached(before, after)).toBe('You reached 3 and 5');

    const [three, five] = after.reminders;
    const reset = await entries.edit(goal.id, { ...after, reminders: [{ ...three, again: true }, five] });
    expect(reset.reminders.map(({ reachedAt }) => Boolean(reachedAt))).toEqual([false, true]);
    await entries.addToCount(goal.id, -9);
    const second = await entries.addToCount(goal.id, 9);
    expect(describeReached(second.before, second.after)).toBe('You reached 3');
  });

  it('has nothing to say about a number that was already behind', async () => {
    const { gameId, entries, texts } = await start();
    const goal = await entries.add({
      gameId,
      kind: 'todo',
      text: 'Coins',
      counter: { ...noCounter, count: 30 },
      reminders: [back],
    });
    await entries.addToCount(goal.id, 1);
    expect(await texts()).toEqual(['Coins']);
    expect(crossed([{ at: 20, reachedAt: null }], 20, 21)).toEqual([]);
  });
});

describe('checklists', () => {
  const step = (text: string, optional = false) => ({ id: null, text, optional });

  it('shows 67% for two of three, and finishes with the last step', async () => {
    const { gameId, entries } = await start();
    const list = await entries.add({
      gameId,
      kind: 'todo',
      text: 'Open the tower',
      counter: { ...noCounter, autoFinish: true },
      steps: [step('Red gem'), step('Blue gem'), step('Green gem'), step('Hat', true), step('  ')],
    });
    expect(list.steps.map(({ text }) => text)).toEqual(['Red gem', 'Blue gem', 'Green gem', 'Hat']);
    const [red, blue, green, hat] = list.steps;
    for (const { id } of [red, blue, hat]) await entries.setDone(id, true);
    const part = (await entries.find(list.id))!;
    expect(describeChecklist(checklistOf(part.steps)!)).toBe('2 of 3, 67%');
    expect(part.doneAt).toBeNull();

    // Steps belong to their checklist and aren't listed a second time.
    const all = await entries.list(gameId);
    expect(sortEntries(all).todos.map(({ text }) => text)).toEqual(['Open the tower']);
    expect(sortEntries(all).finished).toEqual([]);

    await entries.setDone(green.id, true);
    expect((await entries.find(list.id))?.doneAt).not.toBeNull();
    await entries.setDone(green.id, false);
    expect((await entries.find(list.id))?.doneAt).toBeNull();
  });

  it('keeps finished steps through an edit, and refuses steps inside a step', async () => {
    const { gameId, entries } = await start();
    const list = await entries.add({
      gameId,
      kind: 'todo',
      text: 'Pack',
      steps: [step('Rope'), step('Map')],
    });
    const [rope, map] = list.steps;
    await entries.setDone(map.id, true);
    const next = await entries.edit(list.id, {
      ...list,
      steps: [{ ...map, text: 'Old map' }, step('Lamp')],
    });
    expect(next.steps.map(({ text, doneAt }) => [text, Boolean(doneAt)])).toEqual([
      ['Old map', true],
      ['Lamp', false],
    ]);
    expect(await entries.find(rope.id)).toBeNull();
    const inner = (await entries.find(map.id))!;
    await expect(entries.edit(map.id, { ...inner, steps: [step('Loop')] })).rejects.toThrow(ValidationError);

    await entries.remove(list.id);
    expect(await entries.list(gameId)).toEqual([]);
    await entries.restore(list.id);
    expect((await entries.find(list.id))?.steps).toHaveLength(2);
  });

  it('has no percentage without steps', () => {
    expect(checklistOf([])).toBeNull();
    expect(checklistOf([{ optional: true, doneAt: null }])).toBeNull();
  });
});

it('lists what is pinned from every game, without finished ones', async () => {
  const { journal, gameId, entries } = await start();
  const other = await journal.games.add({ title: 'Other Quest' });
  await entries.add({ gameId, kind: 'todo', text: 'First', pinned: true });
  const done = await entries.add({ gameId, kind: 'todo', text: 'Done', pinned: true });
  await entries.setDone(done.id, true);
  await entries.add({ gameId: other.id, kind: 'note', text: 'Second', pinned: true });
  await entries.add({ gameId, kind: 'note', text: 'Loose' });
  expect((await entries.listPinned()).map(({ text }) => text).sort()).toEqual(['First', 'Second']);
});

describe('a goal about several places and discoveries', () => {
  async function several() {
    const { journal, gameId, entries } = await start();
    const at = (name: string) => journal.places.add(gameId, { name, parentId: null, notes: null });
    const [mill, docks, tower] = [await at('Mill'), await at('Docks'), await at('Tower')];
    const found = (text: string) => entries.add({ gameId, kind: 'discovery', text });
    const [red, blue] = [await found('Red gem'), await found('Blue gem')];
    const goal = await entries.add({
      gameId,
      kind: 'todo',
      text: 'Fit the gems',
      placeId: mill,
      otherPlaceIds: [docks, tower],
      sourceId: red.id,
      discoveryIds: [blue.id],
    });
    return { journal, gameId, entries, goal, mill, docks, tower, red, blue };
  }

  it('keeps every link, also while something is deleted', async () => {
    const { journal, entries, goal, mill, docks, tower, red, blue } = await several();
    expect(placeIdsOf(goal)).toEqual([mill, docks, tower]);
    const all = await entries.list(goal.gameId);
    expect(
      relatedOpenEntries(goal, all)
        .map(({ id }) => id)
        .sort(),
    ).toEqual([red.id, blue.id].sort());
    expect(relatedOpenEntries(blue, all).map(({ id }) => id)).toEqual([goal.id]);

    await journal.places.remove(docks);
    await entries.remove(blue.id);
    const less = (await entries.find(goal.id))!;
    expect(less).toMatchObject({ otherPlaceIds: [tower], discoveryIds: [] });
    // Saving without them in sight doesn't cut them loose.
    await entries.edit(goal.id, less);
    await journal.trash.restore('place', docks);
    await journal.trash.restore('entry', blue.id);
    expect(await entries.find(goal.id)).toMatchObject({
      otherPlaceIds: [docks, tower],
      discoveryIds: [blue.id],
    });
    await entries.edit(goal.id, { ...less, otherPlaceIds: [], discoveryIds: [] });
    expect(await entries.find(goal.id)).toMatchObject({ otherPlaceIds: [], discoveryIds: [] });
  });

  it('finds it by any of its places, hides them all, and erases them one by one', async () => {
    const { journal, gameId, entries, goal, docks, blue } = await several();
    const texts = async () => (await journal.search.records()).find(({ id }) => id === goal.id)!.texts;
    expect(await texts()).toEqual(expect.arrayContaining(['Mill', 'Docks', 'Tower']));
    const text = await journal.backup.create();
    await journal.hidden.set(gameId, 'entry', goal.id, { parts: ['place', 'links'], label: null });
    expect(await texts()).not.toEqual(expect.arrayContaining(['Docks']));
    expect(await entries.find(goal.id)).toMatchObject({
      otherPlaceIds: [],
      discoveryIds: [],
      sourceId: null,
    });
    await journal.places.remove(docks);
    await entries.remove(blue.id);
    await journal.trash.eraseAll();
    expect(await entries.reveal(goal.id)).toMatchObject({ otherPlaceIds: [expect.any(String)] });
    await journal.backup.restore(text);
    expect(await entries.find(goal.id)).toEqual(goal);
  });

  it('refuses a place or discovery from another game', async () => {
    const { journal, entries, goal } = await several();
    const other = await journal.games.add({ title: 'Other' });
    const place = await journal.places.add(other.id, { name: 'Far', parentId: null, notes: null });
    const { id } = await entries.add({ gameId: other.id, kind: 'discovery', text: 'Far' });
    await expect(entries.edit(goal.id, { ...goal, otherPlaceIds: [place] })).rejects.toThrow('no longer');
    await expect(entries.edit(goal.id, { ...goal, discoveryIds: [id] })).rejects.toThrow('no longer');
    expect(await entries.find(goal.id)).toMatchObject({ otherPlaceIds: goal.otherPlaceIds });
  });
});

it('starts a counter and a checklist over, and undo brings all of it back', async () => {
  const { journal, gameId } = await start();
  const counter = { count: 0, target: 2, step: 1, unit: 'shells', autoFinish: true };
  const shells = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Shells',
    counter,
    reminders: [{ id: null, at: 1, text: 'Visit the shop' }],
  });
  await journal.entries.addToCount(shells.id, 1);
  await journal.entries.addToCount(shells.id, 1);
  const full = (await journal.entries.find(shells.id))!;
  expect(full.doneAt).not.toBeNull();
  expect(canStartOver(full)).toBe(true);

  const undo = await journal.entries.startOver(shells.id);
  const fresh = (await journal.entries.find(shells.id))!;
  expect(fresh).toMatchObject({ doneAt: null, counter: { ...counter, count: 0 } });
  expect(fresh.reminders[0].reachedAt).toBeNull();
  expect(canStartOver(fresh)).toBe(false);
  const visits = async () =>
    (await journal.entries.list(gameId)).filter(({ text }) => text === 'Visit the shop').length;
  // What the reminder added is the player's now, and it can come again.
  expect(await visits()).toBe(1);
  await undo();
  expect(await journal.entries.find(shells.id)).toMatchObject({
    doneAt: full.doneAt,
    counter: full.counter,
    reminders: full.reminders,
  });
  await journal.entries.startOver(shells.id);
  await journal.entries.addToCount(shells.id, 1);
  expect(await visits()).toBe(2);

  const step = (text: string) => ({ id: null, text, optional: false });
  const list = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Daily',
    steps: [step('Fish'), step('Mine')],
  });
  expect(canStartOver(list)).toBe(false);
  await journal.entries.setDone(list.steps[0].id, true);
  const half = (await journal.entries.find(list.id))!;
  const back = await journal.entries.startOver(list.id);
  expect((await journal.entries.find(list.id))!.steps.map(({ doneAt }) => doneAt)).toEqual([null, null]);
  await back();
  expect((await journal.entries.find(list.id))!.steps).toEqual(half.steps);
  await journal.close();
});

it('takes a tick on a step back with the day it was done before, and that of its list', async () => {
  let today = '2027-01-01T12:00:00.000Z';
  const journal = await openJournal(openNodeDriver(path()), { ...fakeTools(), now: () => new Date(today) });
  const { id: gameId } = await journal.games.add({ title: 'Test Quest' });
  const step = (text: string) => ({ id: null, text, optional: false });
  const { id, steps } = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Three bells',
    steps: [step('Red'), step('Blue')],
    counter: { ...noCounter, autoFinish: true },
  });
  for (const one of steps) await journal.entries.setDone(one.id, true);
  const finished = (await journal.entries.find(id))!;
  expect(finished.doneAt).toBe(today);

  today = '2027-01-09T12:00:00.000Z';
  const takeBack = await journal.entries.tickStep(steps[0].id, false);
  expect((await journal.entries.find(id))!.doneAt).toBeNull();
  await takeBack();
  const after = (await journal.entries.find(id))!;
  expect([after.doneAt, after.finishedItself, after.steps]).toEqual([
    finished.doneAt,
    finished.finishedItself,
    finished.steps,
  ]);
  await journal.close();
});
