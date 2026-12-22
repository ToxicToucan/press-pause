import { describeReached } from '@/components/entries';
import { crossed, noCounter } from '@/domain/counter';
import { checklistOf, describeChecklist, sortEntries } from '@/domain/entry';
import { buildRecap } from '@/domain/recap';
import { ValidationError } from '@/domain/errors';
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
    expect(buildRecap([], [goal]).sections[0].lines[0].count).toBe(
      '17 gold spiders, 3 more until your reminder',
    );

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
