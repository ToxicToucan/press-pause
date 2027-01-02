import { readCode, toCode } from '@/domain/sync/code';
import { mergeRecord } from '@/domain/sync/merge';
import { emptyDrawing } from '@/domain/maps/drawing';
import { sheet, sheetSize } from '@/domain/maps/map';
import { exchange } from '@/state/sync/exchange';
import { makeSeal } from '@/state/sync/seal';
import { createServer } from '@/state/sync/server';
import { blankEntry } from '@/domain/journal/entry';
import { openJournal, type Journal } from '@/storage/journal';
import { readShapes, syncTables } from '@/storage/sync-tables';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { invite, openSyncServer } from './sync-server';

jest.mock('expo-crypto', () => jest.requireActual('./webcrypto'));

const path = useTemporaryJournalPath();
const secret = new Uint8Array(16).map((_, at) => at * 7);

let minute = 0;
async function setUp() {
  const server = openSyncServer();
  const remote = createServer('https://sync.test', await makeSeal(secret), server.fetch);
  await remote.start(invite);
  const open = async (name: string) => {
    let count = 0;
    const journal = await openJournal(openNodeDriver(`${path()}-${name}`), {
      now: () => new Date(Date.UTC(2026, 0, 1, 12, minute++)),
      newId: () => `${name}-${++count}`,
      digest,
    });
    await journal.sync.connect('secret');
    opened.push(journal);
    return journal;
  };
  const sync = async (...journals: Journal[]) => {
    for (const { sync: one } of journals) expect((await exchange(one, remote)).done).toBe(true);
  };
  const [phone, pc] = [await open('phone'), await open('pc')];
  return { server, remote, open, sync, phone, pc };
}
const opened: Journal[] = [];
afterEach(async () => {
  for (const journal of opened.splice(0)) await journal.close();
});

const todo = (gameId: string, text: string) => ({ ...blankEntry, gameId, kind: 'todo' as const, text });

it('brings a game, its notes and its picture over, and the server can read none of it', async () => {
  const { phone, pc, sync, server } = await setUp();
  const { id } = await phone.games.add({ title: 'Moonlit Keep' });
  await phone.entries.add(todo(id, 'Find the brass key'));
  await phone.games.setNotes(id, 'The gate opens at night');
  await sync(phone, pc);
  expect((await pc.games.list()).map(({ title }) => title)).toEqual(['Moonlit Keep']);
  expect((await pc.entries.list(id)).map(({ text }) => text)).toEqual(['Find the brass key']);
  expect(await pc.games.findNotes(id)).toBe('The gate opens at night');
  expect(JSON.stringify(server.dump())).not.toMatch(/Moonlit|brass|gate|entries|games/);
});

it('puts changes to different parts of one note together', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  const entry = await phone.entries.add(todo(id, 'Door'));
  await sync(phone, pc);
  await phone.entries.setDone(entry.id, true);
  await pc.entries.setPinned(entry.id, true);
  await sync(phone, pc, phone);
  for (const journal of [phone, pc]) {
    const [found] = await journal.entries.list(id);
    expect(found).toMatchObject({ pinned: true, doneAt: expect.any(String) });
  }
  expect(await phone.sync.kept()).toEqual([]);
});

it('keeps both versions when the same words changed twice, and lets the player choose', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  await phone.games.setNotes(id, 'Start');
  await sync(phone, pc);
  await phone.games.setNotes(id, 'From the phone');
  await pc.games.setNotes(id, 'From the PC');
  await sync(phone, pc, phone);
  expect(await phone.games.findNotes(id)).toBe('From the PC');
  const [kept] = await phone.sync.kept();
  expect(kept).toMatchObject({
    game: 'A game',
    other: 'From the phone',
    current: 'From the PC',
    fitsBoth: true,
  });

  const undo = await phone.sync.settleKept(kept.id, 'both');
  expect(await phone.games.findNotes(id)).toBe('From the PC\n\nFrom the phone');
  await undo();
  expect(await phone.games.findNotes(id)).toBe('From the PC');
  await phone.sync.settleKept(kept.id, 'use');
  await sync(phone, pc);
  expect(await pc.games.findNotes(id)).toBe('From the phone');
  expect(await pc.sync.kept()).toEqual([]);
});

it('puts both ends under each other when a page grew on both devices', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  await phone.games.setNotes(id, 'Start');
  await sync(phone, pc);
  await phone.games.setNotes(id, 'Start\nOne');
  await pc.games.setNotes(id, 'Start\nTwo');
  await sync(phone, pc, phone);
  expect(await phone.games.findNotes(id)).toBe('Start\nTwo\n\nOne');
  expect(await phone.sync.kept()).toEqual([]);
});

it('never lets a deletion elsewhere take new words along', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  const one = await phone.entries.add(todo(id, 'One'));
  const two = await phone.entries.add(todo(id, 'Two'));
  await sync(phone, pc);
  await phone.entries.remove(one.id);
  await phone.entries.remove(two.id);
  await phone.trash.erase('entry', two.id);
  const [first, second] = await Promise.all([one, two].map(({ id: entry }) => pc.entries.find(entry)));
  await pc.entries.edit(one.id, { ...blankEntry, ...first!, text: 'One, and the lever' });
  await pc.entries.edit(two.id, { ...blankEntry, ...second!, text: 'Two, and the well' });
  await sync(phone, pc, phone);
  // Moved to Deleted, so it comes back. Deleted forever, so only the new words are kept.
  expect((await phone.entries.list(id)).map(({ text }) => text)).toEqual(['One, and the lever']);
  const [kept] = await phone.sync.kept();
  expect(kept).toMatchObject({ other: 'Two, and the well', isGone: true });
  await phone.sync.settleKept(kept.id, 'use');
  expect((await phone.inbox.list()).map(({ text }) => text)).toEqual(['Two, and the well']);
});

it('starts one playthrough when both devices write about a new game first', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  await sync(phone, pc);
  await phone.entries.add(todo(id, 'Phone'));
  await pc.entries.add(todo(id, 'PC'));
  await sync(phone, pc, phone);
  expect(await phone.playthroughs.list(id)).toHaveLength(1);
  expect((await phone.entries.list(id)).map(({ text }) => text).sort()).toEqual(['PC', 'Phone']);
});

it('leaves progress with the playthrough it was made in', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  await phone.entries.add(todo(id, 'Start'));
  await phone.games.setStatus(id, { playState: 'playing', review: 'First time' });
  await sync(phone, pc);
  const { before } = await pc.playthroughs.start(id, { kind: 'newGamePlus', name: null, keepLinks: false });
  await phone.games.setStatus(id, { review: 'First time, and finished' });
  await sync(phone, pc, phone);
  expect((await phone.games.find(id))?.review).toBeNull();
  await phone.playthroughs.switchTo(before);
  expect((await phone.games.find(id))?.review).toBe('First time, and finished');
});

it('switches to a playthrough that was never begun, after another device had it open', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  const again = { kind: 'newGamePlus', name: null, keepLinks: false } as const;
  const { before } = await phone.playthroughs.start(id, again);
  await sync(phone, pc);
  await phone.playthroughs.switchTo(before);
  await pc.playthroughs.start(id, again);
  await sync(phone, pc);
  await pc.playthroughs.switchTo(before);
  expect((await pc.games.find(id))?.playState).toBe('notStarted');
});

it('lets the timer that was started last go on, and counts no minute twice', async () => {
  const { phone, pc, sync } = await setUp();
  const one = await phone.games.add({ title: 'One' });
  const two = await phone.games.add({ title: 'Two' });
  await sync(phone, pc);
  await phone.playTime.start(one.id);
  await pc.playTime.start(two.id);
  await sync(phone, pc, phone);
  for (const journal of [phone, pc]) expect((await journal.playTime.running())?.gameId).toBe(two.id);
  expect((await phone.playTime.find(one.id)).plays[0].endedAt).toEqual(
    (await phone.playTime.find(two.id)).plays[0].startedAt,
  );
});

it('waits while something new belongs on a page that is open', async () => {
  const { phone, pc, sync, remote } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  const { id: entry } = await phone.entries.add(todo(id, 'Door'));
  await sync(phone, pc);
  await phone.entries.setPinned(entry, true);
  await sync(phone);
  const isOpen = (_: string, ids: string[]) => ids.includes(entry);
  expect((await exchange(pc.sync, remote, { isOpen })).done).toBe(false);
  expect((await pc.entries.find(entry))?.pinned).toBe(false);
  await sync(pc);
  expect((await pc.entries.find(entry))?.pinned).toBe(true);
});

it('asks before a restored backup goes to the other devices', async () => {
  const { phone, pc, sync, remote } = await setUp();
  await phone.games.add({ title: 'Old' });
  const backup = await phone.backup.create();
  await phone.games.add({ title: 'New' });
  await sync(phone, pc);
  await phone.backup.restore(backup);
  expect((await exchange(phone.sync, remote)).done).toBe(false);
  expect(await pc.games.list()).toHaveLength(2);

  // Either what the others have comes back,
  await exchange(phone.sync, remote, { replaces: true });
  expect(await phone.games.list()).toHaveLength(2);
  // or the restored one goes everywhere.
  await phone.backup.restore(backup);
  await phone.sync.resume();
  await sync(phone, pc);
  expect((await pc.games.list()).map(({ title }) => title)).toEqual(['Old']);
});

it('takes over a journal, or puts two together', async () => {
  const { phone, pc, sync, remote, open } = await setUp();
  await phone.games.add({ title: 'From the phone' });
  await phone.settings.set('theme', 'midnight');
  await sync(phone);
  await pc.games.add({ title: 'From the PC' });
  await pc.settings.set('theme', 'beige');
  await sync(pc, phone);
  expect((await phone.games.list()).map(({ title }) => title).sort()).toEqual([
    'From the PC',
    'From the phone',
  ]);
  expect(await pc.settings.get('theme')).toBe('midnight');

  const tablet = await open('tablet');
  await tablet.games.add({ title: 'Only a try' });
  await exchange(tablet.sync, remote, { replaces: true });
  expect((await tablet.games.list()).map(({ title }) => title).sort()).toEqual([
    'From the PC',
    'From the phone',
  ]);
  expect(await tablet.sync.changes()).toEqual([]);
});

it('says why it stopped', async () => {
  const { phone, server, remote } = await setUp();
  await phone.games.add({ title: 'A game' });
  server.isOnline = false;
  await expect(exchange(phone.sync, remote)).rejects.toMatchObject({ problem: 'offline' });
  server.isOnline = true;
  await exchange(phone.sync, remote);
  const other = createServer('https://sync.test', await makeSeal(new Uint8Array(16).fill(9)), server.fetch);
  await expect(other.since(0)).rejects.toMatchObject({ problem: 'noAccess' });
  await expect(other.start('a guess')).rejects.toMatchObject({ problem: 'noAccess' });
  await remote.erase();
  await expect(exchange(phone.sync, remote)).rejects.toMatchObject({ problem: 'noAccess' });
  expect(await phone.games.list()).toHaveLength(1);
});

it('refuses a box that the server put in the place of another', async () => {
  const seal = await makeSeal(secret);
  const box = await seal.close('one', 'words');
  expect(await seal.open('one', box)).toBe('words');
  await expect(seal.open('two', box)).rejects.toThrow();
  const long = 'A long page. '.repeat(400);
  expect((await seal.close('one', long)).length).toBeLessThan(1000);
  expect(await seal.open('one', await seal.close('one', long))).toBe(long);
});

it('reads a code however it is typed, and notices a mistake', () => {
  const code = toCode(secret);
  expect(code).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{4}$/);
  expect(readCode(code)).toEqual(secret);
  expect(readCode(` ${code.toLowerCase().replaceAll('-', ' ')}`)).toEqual(secret);
  for (let at = 0; at < code.length; at++) {
    if (code[at] === '-') continue;
    const wrong = code.slice(0, at) + (code[at] === '7' ? '8' : '7') + code.slice(at + 1);
    expect(() => readCode(wrong)).toThrow("That isn't a sync code");
  }
  expect(() => readCode(code.slice(5))).toThrow('28 letters');
  expect(readCode(toCode(new Uint8Array(16).fill(255)))).toEqual(new Uint8Array(16).fill(255));
});

it('never mixes values that belong together', () => {
  const { body } = mergeRecord(
    { base: { x: 1, y: 1 }, mine: { x: 2, y: 1, updated_at: '2' }, theirs: { x: 1, y: 5, updated_at: '1' } },
    { together: [['x', 'y']] },
  );
  expect(body).toMatchObject({ x: 2, y: 1 });
});

it('knows of every column with text whether the player wrote it', async () => {
  const driver = openNodeDriver(path());
  const journal = await openJournal(driver, { now: () => new Date(), newId: () => 'id', digest });
  opened.push(journal);
  const all = <Row>(sql: string) => driver.all<Row>(sql, []);
  const shapes = await readShapes({ all } as unknown as Parameters<typeof readShapes>[0]);
  const others: string[] = [];
  for (const table of syncTables) {
    const { rules, columns } = shapes.get(table)!;
    for (const { name, type, notnull, dflt_value: usual } of await all<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
    }>(`PRAGMA table_info(${table})`)) {
      // Missing means the usual value, so a column that can also be empty would be read wrongly.
      if (usual !== null) expect(`${table}.${name} ${notnull}`).toBe(`${table}.${name} 1`);
      if (type !== 'TEXT' || !columns.includes(name) || rules.words?.includes(name)) continue;
      if (!/(_id|_at|_on)$/.test(name)) others.push(`${table}.${name}`);
    }
    for (const name of [...(rules.words ?? []), ...(rules.together ?? []).flat(), ...(rules.twins ?? [])]) {
      expect(columns).toContain(name);
    }
    expect(rules.words ?? []).toEqual(expect.arrayContaining([...(rules.pages ?? [])]));
  }
  // Add a new one to `words` in sync-tables.ts if the player writes it, or here if not.
  expect(others).toMatchInlineSnapshot(`
   [
     "games.genre",
     "games.cover",
     "games.banner",
     "games.kind",
     "games.spine",
     "games.developer",
     "games.publisher",
     "games.players",
     "editions.platform",
     "editions.region",
     "editions.ownership",
     "editions.format",
     "editions.store",
     "library_entries.play_state",
     "library_entries.priority",
     "library_entries.sections",
     "library_entries.tabs",
     "library_entries.page_colors",
     "library_entries.part_stars",
     "library_entries.tab_order",
     "library_entries.score_as",
     "library_entries.starting_tabs",
     "library_entries.focus_tabs",
     "collections.emoji",
     "placements.pose",
     "playthroughs.kind",
     "playthroughs.play_state",
     "playthroughs.part_stars",
     "playthroughs.score_as",
     "state_changes.was",
     "state_changes.state",
     "state_changes.source",
     "state_changes.filled_day",
     "people.kind",
     "people.portrait",
     "own_tabs.emoji",
     "entries.kind",
     "entries.original_text",
     "entries.discovery_type",
     "entries.stage",
     "connections.kind",
     "connections.certainty",
     "connections.color",
     "sketches.drawing",
     "sketches.preview",
     "maps.drawing",
     "maps.fog",
     "maps.here",
     "maps.off_layers",
     "maps.canvas",
     "achievements.icon",
     "events.icon",
     "events.day",
     "reviews.kind",
     "reviews.day",
     "scripts.kind",
     "script_notes.source",
     "not_here.door",
     "links.kind",
     "links.language",
     "links.place",
     "hidden_parts.parts",
     "hidden_parts.label",
     "hidden_parts.shown_in",
     "finishes.of_game",
     "finishes.of_run",
     "finishes.kind",
     "kept_versions.record",
     "kept_versions.part",
     "kept_versions.value",
     "kept_versions.of_game",
     "settings.value",
   ]
  `);
});

it('gives a note both drawings when it was drawn on in two places', async () => {
  const { phone, pc, sync } = await setUp();
  const { id: gameId } = await phone.games.add({ title: 'A game' });
  const line = (x: number) => ({ ink: 'text' as const, width: 4, points: [x, 0, x, 50] });
  const sheetWith = (...at: number[]) => ({ paper: 'dots' as const, strokes: at.map(line) });
  const { id, entryId } = await phone.sketches.start({ gameId, entryId: null }, sheetWith(1));
  await sync(phone, pc);
  await phone.sketches.draw(id, sheetWith(1, 2));
  await pc.sketches.draw(id, sheetWith(1, 3));
  await sync(phone, pc, phone);
  for (const journal of [phone, pc]) {
    const both = await journal.sketches.reveal(entryId);
    expect(both.map(({ sketch }) => sketch.strokes[1].points[0]).sort()).toEqual([2, 3]);
    expect(await journal.sketches.list(gameId)).toHaveLength(2);
  }
});

it('makes two maps of one that was drawn on twice, and hides the other version too', async () => {
  const { phone, pc, sync } = await setUp();
  const { id } = await phone.games.add({ title: 'A game' });
  const map = await phone.maps.add(id, 'Throne of the traitor', sheet);
  await phone.hidden.set(id, 'map', map, { parts: ['name'], label: 'Somewhere' });
  await sync(phone, pc);
  const room = (x: number) => ({ kind: 'room' as const, x, y: 1, width: 2, height: 2 });
  const blank = emptyDrawing(sheetSize);
  await phone.maps.draw(map, { ...blank, shapes: [room(1)] });
  await pc.maps.draw(map, { ...blank, shapes: [room(9)] });
  await sync(phone, pc, phone);
  for (const journal of [phone, pc]) {
    const maps = await journal.maps.list(id);
    expect(maps.map(({ drawing }) => (drawing!.shapes[0] as { x: number }).x).sort()).toEqual([1, 9]);
    expect(JSON.stringify(maps)).not.toContain('traitor');
  }
});
