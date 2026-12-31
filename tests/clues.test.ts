import { toClues, usedFor, whatItNeeds } from '@/domain/journal/clues';
import { relatedOpenEntries } from '@/domain/journal/entry';
import { narrate } from '@/domain/listen/narration';
import { buildRecap } from '@/domain/sessions/recap';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));

it('links a crescent key to a door, and solving it keeps the theory and shows nothing else', async () => {
  let journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const key = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Crescent key',
    discoveryType: 'item',
  });
  const secret = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Silver bell',
    discoveryType: 'item',
  });
  await journal.hidden.set(gameId, 'entry', secret.id, { parts: ['text'], label: null });
  const door = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Door under the waterfall',
    stage: 'missing',
    needs: 'Something moon-shaped',
    discoveryIds: [key.id, secret.id],
    clues: [
      { kind: 'fact', text: 'It has no handle' },
      { kind: 'theory', text: 'The ferryman locked it' },
      { kind: 'clue', text: ' ' },
    ],
  });
  await journal.close();
  journal = await open('later');

  const entries = await journal.entries.list(gameId);
  const shown = entries.find(({ id }) => id === door.id)!;
  expect(shown.clues).toHaveLength(2);
  expect(whatItNeeds(shown, entries)).toMatch(/^Something moon-shaped, .*Crescent key/);
  expect(usedFor(key, entries).map(({ text }) => text)).toEqual(['Door under the waterfall']);

  // A guess is called one wherever it shows.
  const [{ lines }] = buildRecap([], entries).sections;
  expect(lines[0].count).toMatch(/^Missing something · Needs: .* · Theory: The ferryman locked it$/);
  expect(narrate('discoveries', [], entries)[1].text).toContain('Your theory: The ferryman locked it.');
  const copy = await readableCopy(journal);
  expect(copy).toContain('Theory: The ferryman locked it');
  expect(copy).toContain('Fact: It has no handle');

  await journal.entries.setDone(door.id, true);
  await journal.entries.edit(door.id, { ...door, solution: 'The wind did' });
  const after = await journal.entries.list(gameId);
  const solved = after.find(({ id }) => id === door.id)!;
  expect(solved).toMatchObject({ clues: door.clues, solution: 'The wind did' });
  expect(solved.doneAt).toBeTruthy();
  expect(relatedOpenEntries(solved, after)).toEqual([]);
  expect(JSON.stringify([after, await readableCopy(journal), await journal.search.records()])).not.toContain(
    'Silver bell',
  );
  const found = (await journal.search.records()).find(({ id }) => id === door.id)!;
  expect(found.texts.join(' ')).toContain('It has no handle The ferryman locked it');

  await expect(journal.entries.edit(door.id, { ...door, discoveryIds: [door.id] })).rejects.toThrow(
    'no longer in this game',
  );
  // It all comes back with a backup, and an erased item leaves no link behind.
  const backup = await journal.backup.create();
  expect(backup).toContain('The ferryman locked it');
  await journal.entries.remove(key.id);
  await journal.trash.erase('entry', key.id);
  expect((await journal.entries.find(door.id))?.discoveryIds).toEqual([secret.id]);
  await journal.close();
});

it('leaves what was set aside out of the recap, and last in its list', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ gameId, kind: 'discovery', text: 'Old well', stage: 'ready' });
  await journal.entries.add({ gameId, kind: 'discovery', text: 'Loose brick', stage: 'aside' });
  const entries = await journal.entries.list(gameId);
  expect(buildRecap([], entries).sections[0].lines.map(({ text }) => text)).toEqual(['Old well']);
  expect(narrate('discoveries', [], entries).map(({ text }) => text)).toEqual([
    'Still to solve.',
    'Old well.',
  ]);
  await journal.close();
});

it('reads a damaged list as nothing', () => {
  expect(toClues('{')).toEqual([]);
  expect(toClues('[1, {"kind":"rumor","text":"x"}, {"kind":"clue","text":"y"}]')).toEqual([
    { kind: 'clue', text: 'y' },
  ]);
});
