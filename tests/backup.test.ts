import { parseBackup, summarize } from '@/storage/backup';
import { openJournal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';
import { addSampleGame } from '@/storage/sample';

import { digest, fakeTools, safetyFiles, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();

async function filled() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools('a'));
  const game = await journal.games.add({ title: 'ゼルダ’s “Lantern”', platform: 'SNES', genre: 'rpg' });
  const gone = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(game.id, { playState: 'playing', favorite: true });
  const door = await journal.entries.add({
    gameId: game.id,
    kind: 'discovery',
    text: 'Door',
    place: 'Falls',
  });
  const key = await journal.entries.add({ gameId: game.id, kind: 'todo', text: 'Key', sourceId: door.id });
  await journal.entries.add({
    gameId: game.id,
    kind: 'todo',
    text: 'Coins',
    counter: { count: 1, target: null, step: 1, unit: null, autoFinish: true },
    reminders: [{ id: null, at: 5, text: 'Visit the shop' }],
  });
  await journal.entries.add({
    gameId: game.id,
    kind: 'todo',
    text: 'Pack',
    steps: [{ id: null, text: 'Rope', optional: false }],
  });
  await journal.entries.setDone(key.id, true);
  await journal.sessions.add({
    id: 's',
    gameId: game.id,
    place: 'Falls',
    doing: null,
    nextStep: 'Go in\nthen left',
    accomplished: null,
    notes: null,
    playedAt: '2026-01-01T20:00:00.000Z',
    minutes: 30,
  });
  await addSampleGame(journal);
  await journal.games.setStatus(game.id, {
    overall: 47.3,
    rating: { score: 90, as: 'stars' },
    review: 'Odd',
  });
  await journal.settings.set('theme', 'beige');
  await journal.games.remove(gone.id);
  return { journal, gameId: game.id };
}

const everything = async (journal: Awaited<ReturnType<typeof openJournal>>, gameId: string) => ({
  games: await journal.games.list(),
  deleted: await journal.trash.list(),
  entries: await journal.entries.list(gameId),
  sample: await Promise.all(
    [journal.entries, journal.places, journal.people, journal.sessions].map(async (table) =>
      table.list((await journal.settings.get('sampleGame')) ?? ''),
    ),
  ),
  sessions: await journal.sessions.list(gameId),
  theme: await journal.settings.get('theme'),
});

it('restores everything into an empty journal', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  const empty = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await empty.backup.restore(text);
  expect(await everything(empty, gameId)).toEqual(await everything(journal, gameId));
  // Again over a journal that already has checklists and reminders in it.
  await empty.backup.restore(text);
  expect(await everything(empty, gameId)).toEqual(await everything(journal, gameId));
  expect(summarize(parseBackup(text))).toMatchObject({ games: 2, entries: 30, sessions: 3 });
  await journal.close();
  await empty.close();
});

it('replaces what was there, and hands it back so that can be undone', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  await journal.games.add({ title: 'Added later' });
  const later = await everything(journal, gameId);
  const before = await journal.backup.restore(text);
  expect((await journal.games.list()).map(({ title }) => title)).toEqual([
    'Lantern Hollow (sample)',
    'ゼルダ’s “Lantern”',
  ]);
  await journal.backup.restore(before);
  expect(await everything(journal, gameId)).toEqual(later);
  await journal.close();
});

it('leaves the journal alone when a file is damaged, foreign or newer', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  const now = await everything(journal, gameId);
  const change = (edit: (file: ReturnType<typeof parseBackup>) => void) => {
    const file = parseBackup(text);
    edit(file);
    // As an older version wrote it, so that this reaches the checks behind the hashes.
    delete file.hashes;
    file.formatVersion = 1;
    return JSON.stringify(file);
  };
  const bad = [
    '',
    text.slice(0, -40),
    '{"format":"something else"}',
    change((file) => file.tables.entries.pop()),
    change((file) => (file.tables.entries[0].game_id = 'nobody')),
    change((file) => (file.tables.entries[0].text = null)),
    change((file) => (file.tables.games[0]['id) VALUES (1); --'] = 'x')),
  ];
  for (const file of bad) await expect(journal.backup.restore(file)).rejects.toThrow('damaged');
  await expect(journal.backup.restore(change((file) => (file.schema = 999)))).rejects.toThrow(
    'newer version',
  );
  expect(await everything(journal, gameId)).toEqual(now);
  await journal.close();
});

it('notices a single changed letter or dot, and leaves the journal alone', async () => {
  const { journal, gameId } = await filled();
  await journal.games.setPhoto(gameId, 'cover', { data: 'QUJDREVG', width: 4, height: 3 });
  const text = await journal.backup.create();
  const now = await everything(journal, gameId);
  for (const [from, to] of [
    ['QUJDREVG', 'QUJDREVH'],
    ['"Door"', '"Doom"'],
    [/"entries":"[0-9a-f]/, '"entries":"x'],
  ] as const) {
    const damaged = text.replace(from, to);
    expect(damaged).not.toBe(text);
    await expect(journal.backup.preview(damaged)).rejects.toThrow('damaged');
    await expect(journal.backup.restore(damaged)).rejects.toThrow('damaged');
  }
  const file = JSON.parse(text);
  delete file.hashes.photos;
  delete file.hashes.links;
  file.hashes.games = undefined;
  await expect(journal.backup.restore(JSON.stringify(file))).rejects.toThrow('damaged');
  expect(await everything(journal, gameId)).toEqual(now);
  await journal.close();
});

it('says what a restore would change before it does', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  expect(await journal.backup.preview(text)).toMatchObject({ goes: null, comesBack: null, getsOlder: null });
  await journal.games.add({ title: 'Added later' });
  const [first] = await journal.entries.list(gameId);
  await journal.entries.remove(first.id);
  await journal.games.edit(gameId, { title: 'Renamed' });
  expect(await journal.backup.preview(text)).toMatchObject({
    goes: '1 game',
    gamesThatGo: ['Added later'],
    comesBack: '1 note or to-do',
    getsOlder: '1 game',
  });
  await journal.close();
});

it('never calls a backup the same when it would take something away', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  expect((await journal.backup.preview(text)).isSame).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await journal.games.setNotes(gameId, 'Three pages about the lantern');
  await journal.inbox.add('Which game was the one with the bell?');
  const notes = await journal.backup.preview(text);
  expect(notes).toMatchObject({
    isSame: false,
    goes: '1 note without a game',
    getsOlder: '1 game’s Notes page',
  });
  await journal.backup.restore(text);
  expect((await journal.backup.preview(text)).isSame).toBe(true);
  // Too small to name, and still not the same.
  await journal.games.setQueued(gameId, true);
  expect(await journal.backup.preview(text)).toMatchObject({ isSame: false, goes: null, getsOlder: null });
  await journal.close();
});

const titles = (text: string | null) =>
  text === null ? null : parseBackup(text).tables.games.map(({ title }) => title);
const listed = async (journal: Awaited<ReturnType<typeof openJournal>>) =>
  (await journal.games.list()).map(({ title }) => title);

/** Journal A, then B restored over it. A is only in the copy on the phone by now. */
async function restoredOnce() {
  const files = safetyFiles(path());
  let driver = openNodeDriver(path());
  /** Set to make one statement fail, as SQLite does on a full phone. */
  const fail = { on: null as RegExp | null };
  const open = async () => {
    driver = openNodeDriver(path());
    const refuse = (sql: string) => {
      if (fail.on?.test(sql)) throw new Error('database or disk is full');
    };
    return openJournal(
      {
        ...driver,
        exec: async (sql) => (refuse(sql), driver.exec(sql)),
        run: async (sql, params) => (refuse(sql), driver.run(sql, params)),
      },
      fakeTools('a'),
    );
  };
  const other = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await other.games.add({ title: 'Journal B' });
  const b = await other.backup.create();
  await other.close();
  const journal = await open();
  await journal.games.add({ title: 'Journal A' });
  await journal.backup.restore(b, files.copies);
  expect(await listed(journal)).toEqual(['Journal B']);
  expect(titles(files.read())).toEqual(['Journal A']);
  expect(files.copies.staged()).toEqual([]);
  return { journal, files, b, fail, open };
}

it.each([
  ['the copy can’t be written', 'write', null],
  ['a row doesn’t go in', null, /^INSERT INTO games /],
  ['the copy can’t be noted down', null, /^INSERT INTO drafts /],
  ['the restored journal can’t be saved', null, /^COMMIT/],
] as const)('keeps the earlier copy and the journal when %s', async (what, stop, on) => {
  const { journal, files, fail } = await restoredOnce();
  const a = files.read()!;
  files.stop = stop;
  // From the moment the copy is there, or from the start for a row that comes before it.
  const { stage } = files.copies;
  if (what === 'a row doesn’t go in') fail.on = on;
  files.copies.stage = async (text) => {
    const name = await stage(text);
    fail.on = on;
    return name;
  };
  await expect(journal.backup.restore(a, files.copies)).rejects.toThrow('full');
  files.stop = null;
  fail.on = null;
  files.copies.stage = stage;
  await journal.backup.settle(files.copies);
  expect(await listed(journal)).toEqual(['Journal B']);
  expect(files.read()).toBe(a);
  expect(files.copies.staged()).toEqual([]);
  // And it can still be brought back.
  await journal.backup.restore(a, files.copies);
  expect(await listed(journal)).toEqual(['Journal A']);
  expect(titles(files.read())).toEqual(['Journal B']);
  await journal.close();
});

it('keeps the earlier copy when a file that looks whole doesn’t go in', async () => {
  const { journal, files, b } = await restoredOnce();
  const a = files.read();
  const file = JSON.parse(b);
  file.tables.games.push(file.tables.games[0]);
  file.counts.games = 2;
  file.hashes.games = await digest(JSON.stringify(file.tables.games));
  await expect(journal.backup.restore(JSON.stringify(file), files.copies)).rejects.toThrow('damaged');
  expect(files.read()).toBe(a);
  expect(files.copies.staged()).toEqual([]);
  expect(await listed(journal)).toEqual(['Journal B']);
  await journal.close();
});

it.each(['promote', 'move'] as const)(
  'finishes putting the new copy in its place after the app stopped there (%s)',
  async (stop) => {
    const { journal, files, open } = await restoredOnce();
    files.stop = stop;
    await journal.backup.restore(files.read()!, files.copies);
    expect(await listed(journal)).toEqual(['Journal A']);
    // The earlier copy went or stayed, and the new one is there either way.
    expect(files.copies.staged()).toHaveLength(1);
    await journal.close();

    files.stop = null;
    const again = await open();
    await again.backup.settle(files.copies);
    expect(titles(files.read())).toEqual(['Journal B']);
    expect(files.copies.staged()).toEqual([]);
    await again.backup.settle(files.copies);
    expect(titles(files.read())).toEqual(['Journal B']);
    expect(JSON.parse(await again.backup.create())).not.toHaveProperty('drafts');
    await again.close();
  },
);

it('drops a copy that was made for a restore that never went through', async () => {
  const { journal, files } = await restoredOnce();
  const a = files.read();
  await files.copies.stage(await journal.backup.create());
  await journal.backup.settle(files.copies);
  expect(files.copies.staged()).toEqual([]);
  expect(files.read()).toBe(a);
  await journal.close();
});

/** A journal with a hidden note, a photo and a drawn map. */
async function withSecrets() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools('a'));
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const photo = { data: 'QUJD', width: 4, height: 3 };
  await journal.games.setPhoto(gameId, 'cover', photo);
  const map = await journal.maps.add(gameId, 'Harbor', photo);
  await journal.maps.add(gameId, 'Sketch', 'sheet');
  const note = await journal.entries.add({ gameId, kind: 'note', text: 'The keeper did it' });
  await journal.hidden.set(gameId, 'entry', note.id, { parts: ['text'], label: null });
  return { journal, gameId, noteId: note.id, map };
}

type File = {
  schema: number;
  formatVersion: number;
  flaws?: string[];
  counts: Record<string, number>;
  hashes: Record<string, string>;
  tables: Record<string, Record<string, string | number | null>[]>;
};
/** Changes a file and makes its counts and hashes fit again. */
async function rewrite(text: string, edit: (file: File) => void): Promise<string> {
  const file = JSON.parse(text) as File;
  edit(file);
  for (const [table, rows] of Object.entries(file.tables)) {
    file.counts[table] = rows.length;
    file.hashes[table] = await digest(JSON.stringify(rows));
  }
  return JSON.stringify(file);
}
const without = (table: string) => (file: File) => {
  delete file.tables[table];
  delete file.counts[table];
  delete file.hashes[table];
};

it('refuses a file that isn’t whole, however well the rest of it fits', async () => {
  const { journal, noteId } = await withSecrets();
  const files = safetyFiles(path());
  const text = await journal.backup.create();
  await journal.backup.restore(text, files.copies);
  const kept = files.read();
  const other = await journal.games.add({ title: 'Red Relay' });
  const now = await journal.backup.create();

  const bad: [string, (file: File) => void][] = [
    ...['pictures', 'hidden_parts', 'settings', 'library_entries', 'plays'].map(
      (table) => [`no ${table}`, without(table)] as [string, (file: File) => void],
    ),
    // As builds up to 92 wrote it, before a file said what was wrong with its journal.
    ['no pictures, older', (file) => (without('pictures')(file), delete file.flaws)],
    ['a picture gone', (file) => file.tables.pictures.pop()],
    ['a picture gone, older', (file) => (file.tables.pictures.pop(), delete file.flaws)],
    ['a game that would show nowhere', (file) => file.tables.library_entries.pop()],
    ['a note without its playthrough', (file) => file.tables.playthroughs.pop()],
    ['a column gone', (file) => file.tables.entries.forEach((row) => delete row.details)],
    ['a table nobody knows', (file) => (file.tables.secrets = [{ id: 'x' }])],
    ['hidden for another game', (file) => (file.tables.hidden_parts[0].game_id = other.id)],
    ['a version in between', (file) => (file.formatVersion = 1.5)],
    ['a format that never was', (file) => (file.schema = 0)],
  ];
  for (const [name, edit] of bad) {
    const file = await rewrite(now, edit);
    const refused = async (work: Promise<unknown>) =>
      work.then(
        () => 'accepted',
        (error: Error) => error.message,
      );
    expect([name, await refused(journal.backup.preview(file))]).toEqual([
      name,
      expect.stringMatching('damaged'),
    ]);
    expect([name, await refused(journal.backup.restore(file, files.copies))]).toEqual([
      name,
      expect.stringMatching('damaged'),
    ]);
  }
  expect(files.read()).toBe(kept);
  expect(files.copies.staged()).toEqual([]);
  expect(JSON.parse(await journal.backup.create()).tables).toEqual(JSON.parse(now).tables);
  expect((await journal.entries.find(noteId))!.text).toBe('Hidden note');
  // The same file without a change goes in.
  expect((await journal.backup.preview(await rewrite(now, () => undefined))).isSame).toBe(true);
  await journal.close();
});

it('can always bring back its own journal, also one that had something missing before', async () => {
  const { journal, map } = await withSecrets();
  await journal.close();
  const driver = openNodeDriver(path());
  await driver.exec("UPDATE maps SET picture_id = 'lost' WHERE name = 'Harbor'");
  await driver.close();
  const again = await openJournal(openNodeDriver(path()), fakeTools('b'));
  const text = await again.backup.create();
  expect(JSON.parse(text).flaws).toEqual([`maps/${map}/picture`]);
  await again.games.add({ title: 'Red Relay' });
  await again.backup.restore(text);
  expect(await listed(again)).toEqual(['Tidewatch']);
  expect((await again.backup.preview(text)).isSame).toBe(true);
  await again.close();
});

it('restores a backup from every format there was', async () => {
  const { journal } = await withSecrets();
  const text = await journal.backup.create();
  await journal.close();
  const target = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  for (let schema = 6; schema < migrations.length; schema++) {
    const old = openNodeDriver(`${otherPath()}-${schema}`);
    await old.exec(migrations.slice(0, schema).join('\n'));
    const file = await rewrite(text, (whole) => {
      whole.schema = schema;
      delete whole.flaws;
    });
    const whole = JSON.parse(file) as File;
    for (const table of Object.keys(whole.tables)) {
      const columns = (await old.all<{ name: string }>(`PRAGMA table_info(${table})`, [])).map(
        ({ name }) => name,
      );
      if (columns.length === 0) without(table)(whole);
      else {
        whole.tables[table] = whole.tables[table].map((row) =>
          Object.fromEntries(columns.filter((name) => name in row).map((name) => [name, row[name]])),
        );
      }
    }
    if (schema < 7) whole.tables.games[0].cover = null;
    // Drawn maps came later than maps.
    if (schema < 22) whole.tables.maps = whole.tables.maps?.filter((row) => row.picture_id !== 'sheet');
    if (!whole.tables.maps) delete whole.tables.maps;
    await old.close();
    await target.backup.restore(await rewrite(JSON.stringify(whole), () => undefined));
    expect([schema, await listed(target)]).toEqual([schema, ['Tidewatch']]);
    // From format 9 on, what was hidden stays hidden.
    const [{ id }] = await target.games.list();
    const [note] = await target.entries.list(id);
    expect([schema, note.text]).toEqual([schema, schema < 9 ? 'The keeper did it' : 'Hidden note']);
  }
  await target.close();
});

it('names a change to the Notes page, to what is hidden, to a playthrough and to the inbox', async () => {
  const { journal, gameId, noteId } = await withSecrets();
  const place = await journal.places.add(gameId, { name: 'Mill', parentId: null, notes: null });
  const same = {
    goes: null,
    comesBack: null,
    getsOlder: null,
    getsNewer: null,
    showsAgain: 0,
    hidesAgain: 0,
  };
  const text = await journal.backup.create();
  expect(await journal.backup.preview(text)).toMatchObject({ ...same, isSame: true });

  // Only a word on the Notes page.
  await journal.games.setNotes(gameId, 'Three pages about the lantern');
  const withNotes = await journal.backup.create();
  expect(await journal.backup.preview(text)).toMatchObject({
    ...same,
    isSame: false,
    getsOlder: '1 game’s Notes page',
  });
  // The other way round the backup is the newer one, which is just as much of a change.
  const older = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await older.backup.restore(text);
  expect(await older.backup.preview(withNotes)).toMatchObject({
    ...same,
    isSame: false,
    getsNewer: '1 game’s Notes page',
  });
  await older.close();

  // Only something hidden, and only something shown.
  await journal.backup.restore(text);
  await journal.hidden.set(gameId, 'place', place, { parts: ['name'], label: null });
  expect(await journal.backup.preview(text)).toMatchObject({ ...same, isSame: false, showsAgain: 1 });
  await journal.backup.restore(text);
  await journal.hidden.setShown('entry', noteId, true);
  expect(await journal.backup.preview(text)).toMatchObject({ ...same, isSame: false, hidesAgain: 1 });

  await journal.backup.restore(text);
  await journal.playthroughs.start(gameId, { kind: 'replay', name: 'Blind', keepLinks: false });
  expect(await journal.backup.preview(text)).toMatchObject({ isSame: false, goes: '1 playthrough' });

  await journal.backup.restore(text);
  await journal.inbox.add('Which game had the bell?');
  expect(await journal.backup.preview(text)).toMatchObject({
    ...same,
    isSame: false,
    goes: '1 note without a game',
  });
  await journal.close();
});

it('doesn’t call an older backup the same when it lacks something that is in the journal', async () => {
  const { journal, gameId } = await withSecrets();
  await journal.games.setNotes(gameId, 'Written since');
  const old = await rewrite(await journal.backup.create(), (file) => {
    file.schema = 21;
    for (const row of file.tables.library_entries) {
      delete row.controls;
      row.notes = null;
    }
    for (const row of file.tables.maps) {
      delete row.drawing;
      delete row.fog;
      delete row.here;
      delete row.canvas;
      delete row.north;
      delete row.turned;
      delete row.off_layers;
    }
  });
  expect(await journal.backup.preview(old)).toMatchObject({ isSame: false });
  await journal.games.setControls(gameId, 'A jumps');
  const noControls = await rewrite(await journal.backup.create(), (file) => {
    file.schema = 20;
    for (const row of file.tables.library_entries) delete row.controls;
    for (const row of file.tables.maps) {
      delete row.drawing;
      delete row.fog;
      delete row.here;
      delete row.canvas;
      delete row.north;
      delete row.turned;
      delete row.off_layers;
    }
  });
  const preview = await journal.backup.preview(noControls);
  expect(preview.isSame).toBe(false);
  expect(preview.getsNewer).toBe('1 game’s rating, progress or controls');
  await journal.close();
});

it('keeps half-written text with the journal it belongs to, and out of files that are shared', async () => {
  const { journal, gameId } = await withSecrets();
  const files = safetyFiles(path());
  const shared = await journal.backup.create();
  const key = `stop/${gameId}`;
  const words = { id: 's', notes: 'The lamp only lights when' };
  await journal.drafts.set(key, words);
  await journal.drafts.set('inbox', 'Half a thou');
  expect(await journal.backup.create()).not.toContain('The lamp only');
  expect(await journal.backup.preview(shared)).toMatchObject({ isSame: true, hasDrafts: true });

  // The game in the file has the same ID, and still doesn't get words that aren't its own.
  const before = String(await journal.backup.restore(shared, files.copies));
  expect(await journal.drafts.get(key)).toBeNull();
  expect(await journal.drafts.get('inbox')).toBeNull();
  await journal.drafts.set('inbox', 'Written after the restore');
  expect(await journal.backup.preview(before)).toMatchObject({ bringsDrafts: true, hasDrafts: true });
  await journal.backup.restore(before);
  expect(await journal.drafts.get(key)).toEqual(words);
  expect(await journal.drafts.get('inbox')).toBe('Half a thou');

  // Also from the copy, after the message with Undo is gone.
  await journal.backup.restore(shared, files.copies);
  await journal.backup.restore(files.read()!, files.copies);
  expect(await journal.drafts.get(key)).toEqual(words);

  // One changed letter in it is noticed too.
  await expect(journal.backup.restore(before.replace('The lamp only', 'The lamb only'))).rejects.toThrow(
    'damaged',
  );
  const cut = JSON.parse(before);
  delete cut.drafts;
  await expect(journal.backup.restore(JSON.stringify(cut))).rejects.toThrow('damaged');
  await journal.close();
});

it('brings many photos back to the last dot', async () => {
  const { journal, gameId } = await withSecrets();
  const { copies, read } = safetyFiles(path());
  for (let index = 0; index < 24; index++) {
    const data = Buffer.alloc(150_000, index + 1).toString('base64');
    await journal.photos.add(
      gameId,
      { personId: null, placeId: null, entryId: null },
      { data, width: 40, height: 30 },
    );
  }
  const text = await journal.backup.create();
  const pictures = parseBackup(text).tables.pictures;
  expect(pictures).toHaveLength(26);
  const other = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await other.backup.restore(text, copies);
  await other.backup.restore(read()!, copies);
  await other.backup.restore(read()!, copies);
  expect(parseBackup(await other.backup.create()).tables.pictures).toEqual(pictures);
  await journal.close();
  await other.close();
});

it('says that the pictures are too many for one file, before it reads them', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  // Made in the database, so the test itself never holds it.
  await journal.games.setPhoto(id, 'cover', { data: 'QUJD', width: 3, height: 4 });
  await journal.close();
  const driver = openNodeDriver(path());
  await driver.run("UPDATE pictures SET data = printf('%.*c', 251000000, 'A')", []);
  await driver.close();
  const full = await openJournal(openNodeDriver(path()), fakeTools());
  await expect(full.backup.create()).rejects.toThrow(
    'room for 250.0 MB of pictures, and this journal has 251.0 MB',
  );
  await full.close();
});
