import { blankEntry } from '@/domain/entry';
import { blankPerson } from '@/domain/person';

import type { Journal } from './journal';

/**
 * A made-up game to look around in. Written through the same calls as the
 * player's own notes, and remembered by id so removing it touches nothing else.
 */
export async function addSampleGame({
  games,
  entries,
  people,
  sessions,
  settings,
}: Journal): Promise<string> {
  const { id: gameId } = await games.add({ title: 'Lantern Hollow (sample)', genre: 'mystery' });
  await settings.set('sampleGame', gameId);
  await games.setStatus(gameId, { playState: 'playing', favorite: true, story: 40, overall: 27.5 });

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
    discoveryType: 'item',
    place: 'Docks',
  });
  const door = await add({
    kind: 'discovery',
    text: 'Door behind the waterfall with no handle',
    discoveryType: 'lockedDoor',
    place: 'Castle > East Hall',
    needsReturn: true,
    stage: 'ready',
    discoveryIds: [handle.id],
    clues: [
      { kind: 'fact', text: 'It only shows when the water stops' },
      { kind: 'theory', text: 'The ferryman took the handle' },
    ],
  });
  await add({
    kind: 'discovery',
    text: 'Same moon symbol as the one in the mill',
    discoveryType: 'symbol',
    place: 'Castle > East Hall',
  });
  await add({
    kind: 'discovery',
    text: '4-1-7-2',
    details: 'The gate under the mill',
    discoveryType: 'code',
    place: 'Mill > Cellar',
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
  await add({
    kind: 'todo',
    text: 'Bring gold spiders to Spider Faces',
    personIds: [spiderFaces],
    counter: { count: 17, target: null, step: 1, unit: 'gold spiders', autoFinish: true },
    reminders: [{ id: null, at: 20, text: 'Return to Spider Faces' }],
  });
  await add({
    kind: 'todo',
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
