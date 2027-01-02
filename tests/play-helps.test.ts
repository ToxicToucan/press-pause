import { emptyDrawing } from '@/domain/maps/drawing';
import { sheetSize } from '@/domain/maps/map';
import { nameStamp, stampAt, withStamp } from '@/domain/maps/stamps';
import { aboutControls, photosAbout, wholeGame } from '@/domain/pictures/photo';
import { narrate } from '@/domain/listen/narration';
import { search } from '@/domain/journal/search';
import { buildRecap } from '@/domain/sessions/recap';
import { blankEntry } from '@/domain/journal/entry';
import { withSpots } from '@/components/journal/may-help';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const picture = { data: 'QUJD', width: 40, height: 30 };
const session = {
  place: null,
  doing: null,
  nextStep: null,
  accomplished: 'Got in',
  notes: null,
  playedAt: '2026-01-01T12:00:00.000Z',
  minutes: null,
};

async function start() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  return { journal, gameId };
}
type Journal = Awaited<ReturnType<typeof start>>['journal'];
const found = async (journal: Journal, words: string) =>
  search(await journal.search.records(), words).map(({ kind }) => kind);

it('finds things and places by their other names, and hides those with the name', async () => {
  const { journal, gameId } = await start();
  const entry = await journal.entries.add({
    ...blankEntry,
    kind: 'discovery',
    discoveryType: 'item',
    text: 'Rusted wheel',
    aliases: ['  Sluice handle ', '', 'Sluice handle'],
    gameId,
  });
  expect(entry.aliases).toEqual(['Sluice handle']);
  const place = await journal.places.add(gameId, {
    name: 'Mill',
    aliases: ['Old grinder'],
    parentId: null,
    notes: null,
  });
  expect(await found(journal, 'sluice')).toEqual(['entry']);
  expect(await found(journal, 'grinder')).toEqual(['place']);
  // A change that says nothing about them leaves them alone.
  await journal.places.edit(gameId, place, { name: 'The mill', parentId: null, notes: null });
  expect((await journal.places.list(gameId))[0].aliases).toEqual(['Old grinder']);
  expect(await readableCopy(journal)).toContain('Sluice handle');

  await journal.hidden.set(gameId, 'entry', entry.id, { parts: ['text'], label: null });
  await journal.hidden.set(gameId, 'place', place, { parts: ['name'], label: null });
  expect([...(await found(journal, 'sluice')), ...(await found(journal, 'grinder'))]).toEqual([]);
  expect(await readableCopy(journal)).not.toMatch(/Sluice|grinder/);
  await journal.close();
});

it('keeps which save it was, in the recap, out loud and in copies', async () => {
  const { journal, gameId } = await start();
  await journal.sessions.add({ ...session, saveSlot: 'Slot 3', gameId, id: 'a' });
  await journal.sessions.add({ ...session, playedAt: '2026-01-03T12:00:00.000Z', gameId, id: 'b' });
  const sessions = await journal.sessions.list(gameId);
  const recap = buildRecap(sessions, []);
  // The last one that said it, since the newest one didn't.
  expect(JSON.stringify(recap)).toContain('Slot 3');
  expect(JSON.stringify(narrate('standard', sessions, [], [], []))).toContain('Slot 3');
  expect(await readableCopy(journal)).toContain('Save: Slot 3');
  expect(await found(journal, 'slot 3')).toEqual(['session']);
  await journal.hidden.set(gameId, 'session', 'a', { parts: ['saveSlot'], label: null });
  expect(await found(journal, 'slot 3')).toEqual([]);
  await journal.close();
});

it('keeps photos of the controls for every playthrough, apart from the others', async () => {
  const { journal, gameId } = await start();
  const controls = await journal.photos.add(gameId, aboutControls, picture);
  const other = await journal.photos.add(gameId, wholeGame, picture);
  const about = async (owner: typeof wholeGame) =>
    photosAbout(await journal.photos.list(gameId), owner).map(({ id }) => id);
  expect(await about(aboutControls)).toEqual([controls]);
  expect(await about(wholeGame)).toEqual([other]);
  await journal.playthroughs.start(gameId, { kind: 'newGamePlus', name: null, keepLinks: true });
  expect(await about(aboutControls)).toEqual([controls]);
  expect(await about(wholeGame)).toEqual([]);

  const copy = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await copy.backup.restore(await journal.backup.create());
  expect(photosAbout(await copy.photos.list(gameId), aboutControls)).toHaveLength(1);
  // And they still belong to none of them, so the next one has them too.
  await copy.playthroughs.start(gameId, { kind: 'replay', name: null, keepLinks: true });
  expect(photosAbout(await copy.photos.list(gameId), aboutControls)).toHaveLength(1);
  await copy.close();
  await journal.close();
});

it('saves a new note together with its photos, and finds a photo by its description', async () => {
  const { journal, gameId } = await start();
  const { id } = await journal.entries.add({
    ...blankEntry,
    kind: 'note',
    text: 'Mural',
    gameId,
    photos: [picture, picture],
  });
  const photos = photosAbout(await journal.photos.list(gameId), { ...wholeGame, entryId: id });
  expect(photos).toHaveLength(2);
  await journal.photos.describe(photos[0].id, 'Seven moons in a row');
  expect(await found(journal, 'seven moons')).toEqual(['photo']);
  await journal.hidden.set(gameId, 'photo', photos[0].id, { parts: ['description'], label: null });
  expect(await found(journal, 'seven moons')).toEqual([]);
  await journal.close();
});

it('says after a save when something may help, and nothing when nothing does', async () => {
  const { journal, gameId } = await start();
  const add = (text: string, more: object) =>
    journal.entries.add({ ...blankEntry, kind: 'discovery', text, gameId, ...more });
  await add('Gate', { discoveryType: 'mystery', needs: 'A little key' });
  const key = await add('Mill key', { discoveryType: 'item' });
  const rope = await add('Rope', { discoveryType: 'item' });
  expect(await withSpots('Saved', journal, gameId, [key.id])).toBe(
    'Saved. It may help in 1 spot you wrote down',
  );
  expect(await withSpots('Saved', journal, gameId, [rope.id])).toBe('Saved');
  await journal.close();
});

it('turns a one-way arrow with each tap, all the way around', () => {
  let drawing = emptyDrawing(sheetSize);
  const said = [1, 2, 3, 4, 5].map(() => {
    drawing = withStamp(drawing, stampAt('arrow', drawing, { x: 0.5, y: 0.5 }));
    const [shape] = drawing.shapes;
    return shape.kind === 'stamp' ? nameStamp(shape) : '';
  });
  expect(said).toEqual(['One way, right', 'One way, down', 'One way, left', 'One way, up', 'One way, right']);
  expect(drawing.shapes).toHaveLength(1);
});
