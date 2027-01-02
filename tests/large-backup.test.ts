/** Backups of a journal with more pictures than fit in one text. The tests call that large much sooner. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { pdfAddressOf } from '@/domain/journal/link-address';
import { createBackupRepository, type SafetyCopies } from '@/storage/backup';
import type { PdfFiles } from '@/storage/backup-pdfs';
import { createCopyKeeper } from '@/storage/copies';
import { Database } from '@/storage/database';
import { openJournal } from '@/storage/journal';
import { startsLikeLarge } from '@/storage/large-backup';
import { addSampleGame } from '@/storage/sample';

import { digest, fakeTools, safetyFiles, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { see } from './player';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const most = 2_000;
const picture = (seed: number) => Buffer.alloc(900, seed).toString('base64');
const at = (name: string) => join(dirname(path()), name);
const fileAt = (place: string) => ({ open: async () => openNodeDriver(place) });

/** A journal, and its backups with the small limit, on a connection of their own. */
async function journalAt(place: string, title: string, seeds: number[]) {
  const journal = await openJournal(openNodeDriver(place), fakeTools(title));
  const { id } = await journal.games.add({ title });
  for (const seed of seeds) {
    const about = { personId: null, placeId: null, entryId: null };
    await journal.photos.add(id, about, { data: picture(seed), width: 4, height: 3 });
  }
  const db = new Database(openNodeDriver(place));
  await db.configure('PRAGMA foreign_keys = ON');
  const backup = createBackupRepository(db, { now: () => new Date(Date.UTC(2026, 5, 1)), digest }, most);
  const close = async () => {
    await journal.close();
    await db.close();
  };
  return { journal, backup, db, close };
}
const titles = async (journal: Awaited<ReturnType<typeof openJournal>>) =>
  (await journal.games.list()).map(({ title }) => title);

/** The safety copies of the phone, which can be large too. */
function largeSafety() {
  const files = safetyFiles(path());
  const kept = at('before-restore.json');
  let count = 0;
  const copies: SafetyCopies = {
    ...files.copies,
    large: {
      stage: async (write) => {
        const name = `before-restore.large-${++count}.json`;
        await write(fileAt(at(name)));
        if (files.stop === 'write') throw new Error('disk full');
        return name;
      },
      read: (name) => ({ open: () => fileAt(existsSync(at(name)) ? at(name) : kept).open() }),
    },
  };
  return { files, copies, kept: fileAt(kept) };
}

it('brings a whole journal over in one large file, to the last dot', async () => {
  const from = await journalAt(path(), 'Tidewatch', [1, 2, 3]);
  await addSampleGame(from.journal);
  expect(await from.backup.isLarge()).toBe(true);
  await expect(from.backup.create()).rejects.toThrow('has room for');
  const file = fileAt(at('big.journalbackup'));
  await from.backup.createLarge(file);
  expect(readdirSync(dirname(path())).filter((name) => name.startsWith('big'))).toEqual([
    'big.journalbackup',
  ]);
  expect(startsLikeLarge(readFileSync(at('big.journalbackup')))).toBe(true);
  expect(startsLikeLarge(Buffer.from('{"format":"game-jo'))).toBe(false);
  expect(await from.backup.preview(file)).toMatchObject({ isSame: true, photos: 3 });

  const to = await journalAt(otherPath(), 'Glass Orchard', []);
  expect(await to.backup.isLarge()).toBe(false);
  expect((await to.backup.preview(file)).gamesThatGo).toEqual(['Glass Orchard']);
  const before = await to.backup.restore(file);
  expect(await see(to.journal)).toEqual(await see(from.journal));
  const data = (db: Database) => db.read((sql) => sql.all('SELECT id, data FROM pictures ORDER BY id'));
  expect(await data(to.db)).toEqual(await data(from.db));
  // Both kinds go back and forth.
  await to.backup.putBack(before);
  expect(await titles(to.journal)).toEqual(['Glass Orchard']);
  await from.close();
  await to.close();
});

it('refuses a file that was cut, changed, mixed up or added to, and leaves the journal alone', async () => {
  const from = await journalAt(path(), 'Tidewatch', [1, 2, 3]);
  const good = at('good.db');
  await from.backup.createLarge(fileAt(good));
  const to = await journalAt(otherPath(), 'Glass Orchard', [9]);
  const before = await see(to.journal);

  const edits: Record<string, string> = {
    'a picture is gone': 'DELETE FROM pictures WHERE rowid = 2',
    'a picture too many': "INSERT INTO pictures VALUES ('x', 'QUJD')",
    'another picture in its place': "UPDATE pictures SET data = 'QUJD' WHERE rowid = 2",
    'two pictures switched':
      'UPDATE pictures SET data = (SELECT data FROM pictures AS other WHERE other.rowid = 5 - pictures.rowid) WHERE rowid IN (2, 3)',
    'a picture under another name': "UPDATE pictures SET id = 'x' WHERE rowid = 2",
    'a changed word': "UPDATE backup SET body = replace(body, 'Tidewatch', 'Tidewitch')",
    'no text': 'DELETE FROM backup',
    'two texts': 'INSERT INTO backup SELECT body FROM backup',
    'the older kind of text': `UPDATE backup SET body = replace(body, '"formatVersion":3', '"formatVersion":2')`,
    'something that runs by itself':
      'CREATE TRIGGER t AFTER INSERT ON backup BEGIN DELETE FROM pictures; END',
    'another table': 'CREATE TABLE more (x)',
  };
  const refused = async (name: string, place: string) => {
    for (const act of [to.backup.preview, to.backup.restore, to.backup.putBack]) {
      const said = await act(fileAt(place)).then(
        () => 'nothing',
        (error: Error) => error.message,
      );
      expect(`${name}: ${said}`).toBe(`${name}: This file is damaged or isn't a journal backup.`);
    }
    expect(await see(to.journal)).toEqual(before);
  };
  for (const [name, edit] of Object.entries(edits)) {
    const place = at('bad.db');
    writeFileSync(place, readFileSync(good));
    const driver = openNodeDriver(place);
    await driver.exec(edit);
    await driver.close();
    await refused(name, place);
  }
  const whole = readFileSync(good);
  for (const size of [whole.length - 4096, Math.floor(whole.length / 2), 2000]) {
    writeFileSync(at('bad.db'), whole);
    truncateSync(at('bad.db'), size);
    await refused(`cut at ${size}`, at('bad.db'));
  }
  // The large kind as plain text has no pictures in it, so it is never taken for a backup.
  const text = await new Database(openNodeDriver(good)).read((sql) =>
    sql.first<{ body: string }>('SELECT body FROM backup'),
  );
  await expect(to.backup.preview(text!.body)).rejects.toThrow('newer version');
  await from.close();
  await to.close();
});

it('keeps a large journal before it is replaced, and gives it back with what was half written', async () => {
  const old = await journalAt(path(), 'Tidewatch', [1, 2, 3]);
  await old.journal.drafts.set('inbox', 'Half a thou');
  const now = await see(old.journal);
  const other = await journalAt(otherPath(), 'Glass Orchard', [4, 5]);
  const file = fileAt(at('big.db'));
  await other.backup.createLarge(file);
  await other.close();
  const { files, copies, kept } = largeSafety();

  // A full phone, and a picture that turns out wrong halfway: nothing changes, and nothing stays behind.
  files.stop = 'write';
  await expect(old.backup.restore(file, copies)).rejects.toThrow('disk full');
  await old.backup.settle(copies);
  files.stop = null;
  writeFileSync(at('bad.db'), readFileSync(at('big.db')));
  const driver = openNodeDriver(at('bad.db'));
  await driver.exec("UPDATE pictures SET data = 'QUJD' WHERE rowid = 2");
  await driver.close();
  await expect(old.backup.restore(fileAt(at('bad.db')), copies)).rejects.toThrow('damaged');
  expect(await see(old.journal)).toEqual(now);
  expect(copies.staged()).toEqual([]);
  expect(files.read()).toBeNull();

  const undo = await old.backup.restore(file, copies);
  expect(await titles(old.journal)).toEqual(['Glass Orchard']);
  expect(await old.journal.drafts.get('inbox')).toBeNull();
  expect(copies.staged()).toEqual([]);
  await old.backup.putBack(undo);
  expect(await see(old.journal)).toEqual(now);
  expect(await old.journal.drafts.get('inbox')).toBe('Half a thou');

  // From the kept copy itself, which then makes room for the next one.
  await old.backup.restore(file, copies);
  await old.backup.restore(kept, copies);
  expect(await see(old.journal)).toEqual(now);
  expect((await old.backup.preview(kept)).comesBack).toBe('1 game, 2 photos');

  // The new copy can't take its place yet. Undo still gets the journal that was just replaced.
  files.stop = 'promote';
  const late = await old.backup.restore(file, copies);
  await old.backup.putBack(late);
  expect(await titles(old.journal)).toEqual(['Tidewatch']);
  await old.close();
});

it('opens a large copy that the app made by itself', async () => {
  const { journal, close } = await journalAt(path(), 'Tidewatch', [1, 2, 3]);
  const keeper = createCopyKeeper(
    {
      journal: path(),
      path: at,
      open: async (name) => openNodeDriver(at(name)),
      remove: (name) => rmSync(at(name), { force: true }),
    },
    { now: () => new Date(2026, 0, 1), digest },
    most,
  );
  await keeper.make('asked');
  const [copy] = await keeper.list();
  await keeper.read(copy);
  const source = await keeper.read(copy);
  expect(typeof source).toBe('object');
  expect(await journal.backup.preview(source)).toMatchObject({ isSame: true, photos: 3 });
  await keeper.clear();
  expect(existsSync(at('reading-large.db'))).toBe(false);
  await close();
});

/** PDFs as the phone keeps them, in memory. `full` is a phone without room for the next one. */
function pdfFiles(...texts: string[]) {
  const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
  const kept = new Map(texts.map((text) => [hash(Buffer.from(text)), Uint8Array.from(Buffer.from(text))]));
  const phone = { full: false, kept, names: [...kept.keys()] };
  const files: PdfFiles = {
    size: (sha256) => kept.get(sha256)?.length ?? null,
    read: async (sha256, take) => {
      const bytes = kept.get(sha256)!;
      for (let at = 0; at < bytes.length; at += 10) await take(bytes.slice(at, at + 10));
    },
    add: async (sha256, write) => {
      const pieces: Uint8Array[] = [];
      await write(async (piece) => void pieces.push(piece));
      const bytes = Uint8Array.from(Buffer.concat(pieces));
      if (phone.full || hash(bytes) !== sha256) throw new Error('disk full');
      kept.set(sha256, bytes);
    },
    drop: async (sha256s) => sha256s.forEach((sha256) => kept.delete(sha256)),
    digest: async (piece) => hash(piece),
  };
  return { ...phone, phone, files };
}
const forGame = { personId: null, placeId: null, entryId: null };
const guide = (sha256: string) => ({
  kind: 'manual' as const,
  url: pdfAddressOf(sha256),
  label: null,
  language: null,
  start: null,
});

it('takes the PDFs of manuals along when asked, and brings back those that are missing', async () => {
  const old = pdfFiles('%PDF-1 the long manual of Tidewatch', '%PDF-2 a guide', '%PDF-3 in no game');
  const from = await journalAt(path(), 'Tidewatch', [1]);
  const [{ id: game }] = await from.journal.games.list();
  await from.journal.links.add(game, guide(old.names[0]), forGame, false);
  await from.journal.links.add(game, guide(old.names[1]), forGame, false);
  const lost = 'a'.repeat(64);
  await from.journal.links.add(game, guide(lost), forGame, false);
  const make = (db: Database, files: PdfFiles) =>
    createBackupRepository(db, { now: () => new Date(Date.UTC(2026, 5, 1)), digest }, undefined, files);
  const backup = make(from.db, old.files);
  expect(await backup.pdfRoom()).toEqual({ count: 2, bytes: 35 + 14 });
  const [full, without] = [fileAt(at('full.db')), fileAt(at('without.db'))];
  await backup.createLarge(full, { withPdfs: true });
  await backup.createLarge(without);
  expect((await backup.preview(full)).pdfs).toEqual({ inFile: 2, now: 2, comes: 0, missing: 1 });
  // An app from before this says that it has to be updated, and not that the file is damaged.
  const text = await new Database(openNodeDriver(at('full.db'))).read((sql) =>
    sql.first<{ body: string }>('SELECT body FROM backup'),
  );
  await expect(backup.preview(text!.body)).rejects.toThrow('newer version');

  const fresh = pdfFiles('%PDF-2 a guide');
  const to = await journalAt(otherPath(), 'Glass Orchard', []);
  const there = make(to.db, fresh.files);
  expect((await there.preview(without)).pdfs).toEqual({ inFile: 0, now: 0, comes: 0, missing: 2 });
  expect(await there.preview(full)).toMatchObject({
    pdfs: { inFile: 2, now: 0, comes: 1, missing: 1 },
    now: { games: 1, photos: 0 },
    games: 1,
    photos: 1,
  });

  // A phone without room, and a changed page: nothing is replaced and nothing stays behind.
  fresh.phone.full = true;
  await expect(there.restore(full)).rejects.toThrow('disk full');
  fresh.phone.full = false;
  const edits = {
    'a changed page': "UPDATE pictures SET data = x'00' WHERE id LIKE 'pdf:%/1'",
    'a page too few': "DELETE FROM pictures WHERE id LIKE 'pdf:%/1'",
    'text for a page': "UPDATE pictures SET data = 'QUJD' WHERE id LIKE 'pdf:%/1'",
    'no list': `UPDATE backup SET body = replace(body, '"pdfs":', '"pdfz":')`,
    'a wrong name': `UPDATE backup SET body = replace(body, '"sha256":"', '"sha256":"x')`,
  };
  for (const [name, edit] of Object.entries(edits)) {
    writeFileSync(at('bad.db'), readFileSync(at('full.db')));
    const driver = openNodeDriver(at('bad.db'));
    await driver.exec(edit);
    await driver.close();
    for (const act of [there.preview, there.restore]) {
      const said = await act(fileAt(at('bad.db'))).then(
        () => 'nothing',
        (error: Error) => error.message,
      );
      expect(`${name}: ${said}`).toBe(`${name}: This file is damaged or isn't a journal backup.`);
    }
  }
  expect(await titles(to.journal)).toEqual(['Glass Orchard']);
  expect([...fresh.kept.keys()]).toEqual([old.names[1]]);

  await there.restore(full);
  expect(await titles(to.journal)).toEqual(['Tidewatch']);
  expect(fresh.kept.get(old.names[0])).toEqual(old.kept.get(old.names[0]));
  expect(fresh.kept.size).toBe(2);
  await from.close();
  await to.close();
});
