/** Fills the sample game, Lantern Hollow, with one small example of everything the app can keep. */

import { gridOf, type Cell } from '@/domain/maps/drawing';
import { fullFog, rubFog } from '@/domain/maps/fog';
import { sheet, sheetSize } from '@/domain/maps/map';
import { blankAchievement } from '@/domain/journal/achievement';
import { blankConnection } from '@/domain/world/connection';
import { today } from '@/domain/basics/dates';
import { blankEvent } from '@/domain/journal/event';
import { blankEntry, type EntryDetails } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { plainLook } from '@/domain/games/layouts';
import { blankPerson } from '@/domain/world/person';
import { noteSpot } from '@/domain/journal/try-here';

import type { Sketch } from '@/domain/sketch/sketch';
import type { Journal } from './journal';
import { sampleMap } from './sample-map';

/** Goes up when the sample game gets something new, so a player with an older one is offered the new one. */
export const sampleVersion = 18;

const sampleTitle = 'Lantern Hollow (sample)';

/**
 * A made-up game to look around in. Written through the same calls as the
 * player's own notes, and remembered by id so removing it touches nothing else.
 */
export function addSampleGame(journal: Journal): Promise<string> {
  return journal.together(async () => {
    const gameId = await addSampleBasics(journal);
    await addSampleExtras(journal, gameId);
    // Last, so one that was cut short counts as an old one.
    await journal.settings.set('sampleVersion', String(sampleVersion));
    return gameId;
  });
}

/**
 * Adds today's sample game next to an older one. The player may have written in the old one,
 * so it stays as a game like any other, with a name that tells them apart.
 */
export async function renewSampleGame(journal: Journal, old: Game): Promise<string> {
  const gameId = await addSampleGame(journal);
  if (old.title === sampleTitle) {
    await journal.games.edit(old.id, { ...old, title: 'Lantern Hollow (old sample)' });
  }
  // Its made-up time was never part of the player's year.
  const leftOut = (await journal.settings.get('yearLeavesOut')) ?? '';
  await journal.settings.set('yearLeavesOut', [leftOut, old.id].filter(Boolean).join(','));
  return gameId;
}

/** The first notes in it. The simulator tour starts from these alone: see scripts/tour-journal.ts. */
export async function addSampleBasics({
  games,
  entries,
  people,
  sessions,
  settings,
}: Journal): Promise<string> {
  const { id: gameId } = await games.add(
    {
      title: sampleTitle,
      genre: 'mystery',
      developer: 'Made-up Works',
      publisher: 'Paper Moon Games',
      players: '1',
      description:
        'One by one, the lamps of a small harbor town go out. Light your own and find out who is putting them out, and why nobody will talk about it.\n\nWalk the docks, the mill and the castle on the hill. Everyone here knows something, and nobody says it twice.',
    },
    undefined,
    // It has something of everything, whatever new games start with.
    plainLook,
  );
  // Remembered, so the app can offer to remove it and doesn't count it as the player's own.
  await settings.set('sampleGame', gameId);
  await games.setStatus(gameId, { playState: 'playing', favorite: true, story: 40, overall: 27.5 });

  // The order matters: people, places and items come first, and then the notes that are linked to them.
  const watch = await people.add(gameId, { ...blankPerson, kind: 'group', name: 'Night Watch' });
  const spiderFaces = await people.add(gameId, {
    ...blankPerson,
    name: 'Spider Faces',
    officialName: 'Mirelle Voss',
    description: 'Tall, always near webs',
    status: 'Wants revenge',
    firstMet: 'By the well, at night',
    place: 'Mill > Cellar',
    groupIds: [watch],
  });

  const add = (details: Partial<typeof blankEntry> & { kind: 'note' | 'todo' | 'discovery'; text: string }) =>
    entries.add({ ...blankEntry, ...details, gameId });
  const handle = await add({
    kind: 'discovery',
    text: 'Bronze door handle',
    aliases: ['Moon handle'],
    discoveryType: 'item',
    place: 'Docks',
  });
  // A mystery with everything one can have: a place, clues, and what is needed to solve it.
  const door = await add({
    kind: 'discovery',
    text: 'Door behind the waterfall with no handle',
    discoveryType: 'mystery',
    place: 'Castle > East Hall',
    needsReturn: true,
    stage: 'ready',
    discoveryIds: [handle.id],
    clues: [
      { kind: 'fact', text: 'It only shows when the water stops' },
      { kind: 'tried', text: 'Pushing it, and the mill key' },
      { kind: 'theory', text: 'The ferryman took the handle' },
    ],
  });
  await add({
    kind: 'note',
    text: 'Same moon symbol as the one in the mill',
    place: 'Castle > East Hall',
  });
  await add({
    kind: 'discovery',
    text: '4-1-7-2',
    details: 'The gate under the mill',
    discoveryType: 'code',
    place: 'Mill > Cellar',
  });
  await add({
    kind: 'discovery',
    text: 'Lantern oil',
    details: 'The ferryman trades it for a ride',
    discoveryType: 'item',
    counter: { ...blankEntry.counter, count: 3 },
  });
  await add({ kind: 'discovery', text: 'Double jump', discoveryType: 'power' });
  await add({
    kind: 'note',
    text: 'The ferryman only talks after the second bell',
    place: 'Docks',
  });
  await entries.add({
    ...blankEntry,
    gameId,
    kind: 'todo',
    text: 'Find what opens the waterfall door',
    sourceId: door.id,
  });
  // Written from the door's pin on the map.
  await entries.add({
    ...blankEntry,
    gameId,
    kind: 'note',
    text: 'You can hear a bell behind the waterfall',
    place: door.place,
    placeId: door.placeId,
    sourceId: door.id,
  });
  await add({
    kind: 'todo',
    // A to-do that counts, and says something once the count gets there.
    text: 'Bring gold spiders to Spider Faces',
    personIds: [spiderFaces],
    counter: { count: 17, target: null, step: 1, unit: 'gold spiders', autoFinish: true },
    reminders: [{ id: null, at: 20, text: 'Return to Spider Faces' }],
  });
  await add({
    kind: 'todo',
    // A to-do with steps, which is finished when they all are.
    text: 'Light the three lanterns',
    counter: { ...blankEntry.counter, autoFinish: true },
    steps: ['Mill', 'Docks', 'East Hall'].map((text) => ({ id: null, text, optional: false })),
  });
  await sessions.add({
    place: 'Castle > East Hall',
    doing: 'Looking for a way behind the waterfall',
    nextStep: 'Ask the ferryman about the moon symbol',
    accomplished: 'Got into the castle',
    notes: null,
    playedAt: new Date().toISOString(),
    minutes: 45,
    gameId,
    id: sessions.newId(),
  });
  return gameId;
}

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};

/** A moon in a ring, for the note about that symbol. */
const sampleSketch: Sketch = {
  paper: 'dots',
  strokes: [
    {
      ink: 'yellow',
      width: 20,
      marker: true,
      points: [
        210, 150, 208, 166, 202, 180, 192, 192, 180, 202, 166, 208, 150, 210, 134, 208, 120, 202, 108, 192,
        98, 180, 92, 166, 90, 150, 92, 134, 98, 120, 108, 108, 120, 98, 134, 92, 150, 90, 166, 92, 180, 98,
        192, 108, 202, 120, 208, 134, 210, 150,
      ],
    },
    {
      ink: 'text',
      width: 4,
      points: [
        236, 150, 233, 172, 224, 193, 211, 211, 193, 224, 172, 233, 150, 236, 128, 233, 107, 224, 89, 211, 76,
        193, 67, 172, 64, 150, 67, 128, 76, 107, 89, 89, 107, 76, 128, 67, 150, 64, 172, 67, 193, 76, 211, 89,
        224, 107, 233, 128, 236, 150,
      ],
    },
    {
      ink: 'text',
      width: 4,
      points: [
        175, 181, 165, 187, 154, 190, 143, 189, 132, 186, 123, 180, 116, 171, 111, 161, 110, 150, 112, 139,
        116, 128, 124, 120, 133, 114, 144, 110, 155, 110, 166, 113, 175, 119, 181, 121, 173, 120, 165, 121,
        157, 124, 151, 128, 146, 135, 143, 142, 142, 150, 143, 158, 146, 165, 151, 171, 157, 176, 164, 179,
        172, 180, 180, 179,
      ],
    },
    { ink: 'red', width: 4, points: [150, 30, 150, 56] },
    { ink: 'red', width: 4, points: [150, 244, 150, 270] },
    { ink: 'red', width: 4, points: [30, 150, 56, 150] },
    { ink: 'red', width: 4, points: [244, 150, 270, 150] },
  ],
};

/**
 * One small example of each newer feature. A feature that keeps something with a game gets one
 * here too, and `sampleVersion` goes up. tests/sample.test.ts names the ones that are missing.
 */
async function addSampleExtras(journal: Journal, gameId: string): Promise<void> {
  const { games, entries, people, places, sessions, connections, maps, achievements } = journal;
  const add = (details: Partial<EntryDetails> & { kind: 'note' | 'todo' | 'discovery'; text: string }) =>
    entries.add({ ...blankEntry, ...details, gameId });
  const known = await entries.list(gameId);
  const entryNamed = (start: string) => known.find(({ text }) => text.startsWith(start))!.id;
  const door = entryNamed('Door behind');

  const orla = await people.add(gameId, {
    ...blankPerson,
    name: 'Captain Orla',
    description: 'Never takes her left glove off',
    status: 'Hiding something',
    place: 'Castle',
  });
  const ferryman = await people.add(gameId, {
    ...blankPerson,
    name: 'The ferryman',
    officialName: 'Tam Reed',
    status: 'Helpful, for a coin',
    place: 'Docks',
  });
  const lamplighter = await people.add(gameId, {
    ...blankPerson,
    name: 'The lamplighter',
    status: 'Missing since the storm',
  });
  const everyone = await people.list(gameId);
  const personNamed = (wanted: string) => everyone.find(({ name }) => name === wanted)!.id;
  const watch = personNamed('Night Watch');
  const spiderFaces = personNamed('Spider Faces');

  for (const [personId, x, y] of [
    [watch, 0, -195],
    [spiderFaces, -120, 0],
    [orla, 120, 0],
    [lamplighter, -120, 195],
    [ferryman, 120, 195],
  ] as const) {
    await connections.moveCard(gameId, personId, { x, y });
  }
  const connect = (details: Partial<typeof blankConnection>) =>
    connections.add(gameId, { ...blankConnection, ...details });
  await connect({
    fromId: spiderFaces,
    toId: watch,
    kind: 'enemy',
    label: 'Wants revenge',
    points: true,
  });
  await connect({ fromId: orla, toId: watch, kind: 'member', label: 'Leads', points: true });
  await connect({
    fromId: spiderFaces,
    toId: orla,
    kind: 'family',
    label: 'Sisters',
    certainty: 'theory',
    notes: 'They hum the same song.',
  });
  await connect({ fromId: orla, toId: ferryman, kind: 'suspects', points: true, entryIds: [door] });
  await connect({ fromId: lamplighter, toId: ferryman, kind: 'ally', label: 'Old friends' });

  const map = await maps.add(gameId, 'Lantern Hollow', sampleMap);
  // Stairs that lead to the mill and back.
  const [mapGrid, millGrid] = [gridOf(sampleMap), gridOf(sheetSize)];
  const docks = (await places.list(gameId)).find(({ name }) => name === 'Docks')!;
  await maps.addPin(map, { x: 0.71, y: 0.3 }, { kind: 'entry', id: door });
  await maps.addPin(map, { x: 0.44, y: 0.78 }, { kind: 'place', id: docks.id });
  // One the player drew, with a part they haven't been to yet.
  const mill = await maps.add(gameId, 'Mill', sheet);
  await maps.draw(mill, {
    ...millGrid,
    shapes: [
      { kind: 'room', x: 3, y: 4, width: 7, height: 6 },
      { kind: 'room', x: 14, y: 3, width: 7, height: 6 },
      { kind: 'room', x: 13, y: 16, width: 8, height: 7 },
      { kind: 'path', cells: [9, 10, 11, 12, 13, 14].map((x): Cell => [x, 6]) },
      { kind: 'path', cells: [8, 9, 10, 11, 12, 13, 14, 15, 16].map((y): Cell => [17, y]) },
      {
        kind: 'pen',
        points: [0.21, 0.19, 0.25, 0.17, 0.3, 0.19, 0.31, 0.23, 0.27, 0.26, 0.22, 0.24, 0.21, 0.19],
      },
      { kind: 'stamp', icon: 'stairs', x: 8.5, y: 8.5, to: map },
      { kind: 'stamp', icon: 'chest', x: 6.5, y: 5.5 },
      // A gate that only opens from this side.
      { kind: 'stamp', icon: 'arrow', x: 11.5, y: 6.5 },
      { kind: 'stamp', icon: 'door', x: 14, y: 6.5, state: 'locked', needs: 'Mill key' },
      { kind: 'label', text: 'Smells of flour', x: 17.5, y: 7.6 },
      { kind: 'stamp', icon: 'key', x: 5.5, y: 8.5 },
      { kind: 'stamp', icon: 'save', x: 19.5, y: 4.5 },
      // Up in the same mill, a floor of its own.
      { kind: 'stamp', icon: 'stairs', x: 15.5, y: 7.5, to: mill, toFloor: 2 },
      { kind: 'stamp', icon: 'stairs', x: 15.5, y: 7.5, to: mill, toFloor: 1, floor: 2 },
      { kind: 'room', x: 12, y: 2, width: 9, height: 8, floor: 2 },
      { kind: 'path', cells: [7, 8, 9, 10, 11].map((x): Cell => [x, 5]), floor: 2 },
      { kind: 'room', x: 3, y: 3, width: 4, height: 5, floor: 2 },
      { kind: 'stamp', icon: 'chest', x: 5, y: 5.5, floor: 2 },
      { kind: 'label', text: 'Loft', x: 18, y: 5.5, floor: 2 },
    ],
  });
  await maps.draw(map, {
    ...mapGrid,
    shapes: [
      { kind: 'stamp', icon: 'stairs', x: Math.round(mapGrid.across * 0.27), y: mapGrid.down / 2, to: mill },
    ],
  });
  await maps.setHere(map, { x: 0.5, y: 0.55 });
  await maps.cover(
    mill,
    [
      { x: 0.2, y: 0.18 },
      { x: 0.32, y: 0.25 },
      { x: 0.46, y: 0.2 },
      { x: 0.56, y: 0.2 },
      { x: 0.62, y: 0.18 },
      { x: 0.78, y: 0.14 },
      { x: 0.8, y: 0.24 },
      { x: 0.72, y: 0.32 },
      { x: 0.2, y: 0.17, floor: 2 },
      { x: 0.64, y: 0.24, floor: 2 },
      { x: 0.55, y: 0.14, floor: 2 },
      { x: 0.7, y: 0.14, floor: 2 },
      { x: 0.8, y: 0.24, floor: 2 },
      { x: 0.42, y: 0.18, floor: 2 },
    ].reduce((fog, at) => rubFog(fog, at, 'open'), fullFog(sheetSize)),
  );

  // Played a month before anything was written down, so nothing else in the journal could know.
  const earlier = new Date();
  earlier.setDate(1);
  earlier.setMonth(earlier.getMonth() - 1);
  const month = today(earlier).slice(0, 7);
  await journal.years.save({ gameId, year: Number(month.slice(0, 4)), months: [{ month, isIn: true }] });

  await games.setNotes(
    gameId,
    `# Plan
- [x] Open the gate under the [[Mill]]
- [ ] Light the lanterns: Mill first, then the [[Docks]]
- [ ] Find out what [[The ferryman]] is hiding

The lanterns go out *one at a time*. Play this one **with headphones**.`,
  );
  await games.setControls(
    gameId,
    'Hold L2 to parry\nTap circle twice to roll\nD-pad down swaps lanterns\nHold triangle to light a lantern',
  );
  await achievements.add(gameId, { ...blankAchievement, title: 'Got into the castle', earnedOn: today() });
  await achievements.add(gameId, {
    ...blankAchievement,
    title: 'Best spider catcher in town',
    icon: '🕷',
    entryId: entryNamed('Bring gold spiders'),
  });

  await add({
    kind: 'note',
    text: `# Night market
Opens when the *second* bell rings, behind the [[Docks]].

- Lamp oil, 4 coins
- A map of the east side, **sold out**
- [[The lamplighter]] buys spiders here

> "Never pay the first price."`,
  });

  // What happened in the town, in the player's own order, and one real day for the other timeline.
  for (const event of [
    { title: 'The lighthouse goes dark', storyDate: 'Year 988', icon: '🌙' },
    {
      title: 'The great flood',
      storyDate: 'Year 988',
      icon: '🌊',
      notes: 'Took the old mill. [[Captain Orla]] was a child then.',
    },
    { title: 'The first lantern is lit', storyDate: 'Year 1012', icon: '🔥' },
    { title: 'You arrive in town', storyDate: 'Night 1', icon: '🚪' },
  ]) {
    await journal.events.add(gameId, { ...blankEvent, ...event });
  }
  await journal.events.add(gameId, {
    ...blankEvent,
    title: 'Now playing on the big TV',
    icon: '📺',
    day: today(daysAgo(3)),
  });

  const recipes = await journal.ownTabs.save(gameId, null, { name: 'Recipes', emoji: '🥣' });
  await add({ kind: 'note', text: 'Moon soup: pumpkin, salt, river mint', tabId: recipes });

  const secret = await add({
    kind: 'discovery',
    text: 'Captain Orla put out the lanterns herself',
    discoveryType: 'mystery',
    place: 'Castle',
    otherPlaceIds: [docks.id],
  });
  await journal.hidden.set(gameId, 'entry', secret.id, {
    parts: ['text'],
    label: 'Who put out the lanterns',
  });

  await games.setStatus(gameId, {
    rating: { score: 80, as: 'stars' },
    partRatings: [
      { name: 'Music', score: 100, as: 'stars' },
      { name: 'Story', score: 80, as: 'stars' },
    ],
  });
  await journal.reviews.add(gameId, {
    kind: 'first',
    text: 'Spooky, but cozy. I walked around for ten minutes just looking at the lamps.',
    day: today(daysAgo(6)),
  });
  await sessions.add({
    place: 'Docks',
    doing: 'Trying to get the ferryman to talk',
    nextStep: 'Wait for the second bell',
    accomplished: 'Lit the lantern at the mill',
    notes: null,
    saveSlot: 'Slot 2',
    playedAt: daysAgo(2).toISOString(),
    minutes: 30,
    gameId,
    id: sessions.newId(),
  });

  // What the ferryman is asked about, drawn by hand.
  const symbol = await add({
    kind: 'discovery',
    text: 'Moon symbol over the mill door',
    discoveryType: 'symbol',
    place: 'Mill',
  });
  await journal.sketches.start({ gameId, entryId: symbol.id }, sampleSketch);

  // A key that fits a door and a chest by the words used, and one place where it was tried already.
  const key = await add({ kind: 'discovery', text: 'Mill key', discoveryType: 'item', place: 'Docks' });
  await add({
    kind: 'discovery',
    text: 'Small chest under the stairs',
    discoveryType: 'mystery',
    needs: 'A little key',
    place: 'Mill > Cellar',
    needsReturn: true,
  });
  const box = await add({
    kind: 'discovery',
    text: 'Music box that needs winding',
    discoveryType: 'mystery',
    needs: 'A tiny key',
    place: 'Castle',
    needsReturn: true,
  });
  await journal.goings.setNotHere(gameId, key.id, noteSpot(box));
  // What this waits for is something to do, not something to have.
  await add({
    kind: 'discovery',
    text: 'The ferryman’s locked hut',
    discoveryType: 'mystery',
    needs: 'After I bring the gold spiders',
    place: 'Docks',
    needsReturn: true,
  });
  await add({ kind: 'note', text: 'Never light a lantern while the bell rings', pinned: true });
  const ask = await add({ kind: 'todo', text: 'Ask the ferryman about the moon symbol', place: 'Docks' });
  await journal.goings.set(gameId, { text: null, todoId: ask.id });
  await journal.entries.setGoal(ask.id, true);

  // Shown once scripts are turned on.
  const { scripts } = journal;
  await scripts.start(gameId, 'review');
  const [hook, story] = (await scripts.find(gameId)).script!.parts;
  await journal.pages.write(
    { kind: 'script', id: hook.id },
    `The first thing Lantern Hollow does is turn the lights off. One lantern, then the next, *all the way down the street*. Nobody in town says a word about it.

I spent ten minutes just looking at the lamps. Then I noticed that the only person who wasn’t looking at them was [[Captain Orla]].`,
  );
  const [impression] = await journal.reviews.list(gameId);
  await scripts.addNotes(gameId, hook.id, [
    { source: 'review', sourceId: impression.id },
    { source: 'person', sourceId: orla },
  ]);
  await scripts.setUsed((await scripts.find(gameId)).notes[0].id, true);
  await scripts.addNotes(gameId, story.id, [{ source: 'entry', sourceId: secret.id }]);
  await scripts.addNotes(gameId, null, [
    { source: 'entry', sourceId: door },
    { source: 'person', sourceId: lamplighter },
  ]);

  // Another one for the same game, to talk from. The review is the one that shows.
  await scripts.start(gameId, 'points');
  const { script: points, scripts: both } = await scripts.find(gameId);
  await journal.pages.write(
    { kind: 'script', id: points!.parts[0].id },
    '- the lamps go out one by one\n- nobody in town says a word about it',
  );
  await scripts.open(both[0].id);

  // The first playthrough is the one that opens.
  const { before } = await journal.playthroughs.start(gameId, {
    kind: 'challenge',
    name: 'No lanterns',
    keepLinks: true,
  });
  const dark = await add({ kind: 'todo', text: 'Reach the castle without lighting a lantern' });
  await journal.entries.setGoal(dark.id, true);
  await journal.playthroughs.switchTo(before);
}
