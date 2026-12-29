import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, posix } from 'node:path';

import { unzipSync } from 'fflate';

import { blankConnection } from '@/domain/world/connection';
import { blankEntry } from '@/domain/journal/entry';
import { createNamer, properties, prose, toFileName, wikiLink } from '@/domain/files/obsidian';
import { blankPerson } from '@/domain/world/person';
import { recordFile, syncFolder, type Disk } from '@/storage/folder-sync';
import { openJournal, type Journal } from '@/storage/journal';
import { obsidianExport, type ObsidianExport } from '@/storage/obsidian';
import { zipExport } from '@/storage/obsidian-zip';
import { pictureFinder } from '@/storage/pictures-out';
import { addSampleGame } from '@/storage/sample';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());
const jpeg = { data: 'QUJD', width: 4, height: 3 };
const tools = (journal: Journal) => ({
  digest,
  findPicture: pictureFinder(journal),
});

function folderAt(root: string): Disk {
  const at = (file: string) => join(root, file);
  const write = (file: string, data: string | Buffer) => {
    mkdirSync(dirname(at(file)), { recursive: true });
    writeFileSync(at(file), data);
  };
  return {
    read: async (file) => (existsSync(at(file)) ? readFileSync(at(file), 'utf8') : null),
    size: async (file) => (existsSync(at(file)) ? statSync(at(file)).size : null),
    write: async (file, text) => write(file, text),
    writePicture: async (file, data) => write(file, Buffer.from(data, 'base64')),
    remove: async (file) => {
      rmSync(at(file));
      for (let folder = dirname(at(file)); readdirSync(folder).length === 0; folder = dirname(folder)) {
        rmdirSync(folder);
      }
    },
  };
}

const noteAt = ({ notes }: ObsidianExport, end: string) => {
  const found = notes.filter((note) => note.path.endsWith(end));
  expect(found.map((note) => note.path)).toHaveLength(1);
  return found[0].text;
};

/** Every [[link]] and ![[picture]] has to lead to a file that is in the folder. */
function brokenLinks({ folder, notes, pictures }: ObsidianExport): string[] {
  const files = new Set([...notes, ...pictures].map((file) => `${folder}/${file.path}`));
  return notes.flatMap(({ path: from, text }) =>
    [...text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)]
      .map(([, target]) =>
        /^\.\.?\//.test(target) ? posix.join(folder, dirname(from), target) : `not relative: ${target}`,
      )
      .filter((target) => !files.has(target) && !files.has(`${target}.md`)),
  );
}

it('makes names that work in links and on every computer', () => {
  expect(toFileName('Who took it? [#3] a/b|c: "x"')).toBe('Who took it 3 a b c x');
  expect(toFileName('../..')).toBe('Untitled');
  expect(toFileName('CON')).toBe('CON -');
  expect(toFileName('夢'.repeat(90))).toBe('夢'.repeat(60));
  const nameFor = createNamer();
  expect([nameFor('a/', 'Mill'), nameFor('a/', 'mill'), nameFor('b/', 'Mill')]).toEqual([
    'a/Mill',
    'a/mill 2',
    'b/Mill',
  ]);
});

it('keeps words from disappearing or turning into something else', () => {
  expect(prose('Press <A>, 3 < 4, 50%% off')).toBe('Press \\<A>, 3 < 4, 50\\%\\% off');
  expect(prose('**bold** and\n```\ncode\n```')).toBe('**bold** and\n```\ncode\n```');
  expect(prose('```\nnever closed')).toBe('\\`\\`\\`\nnever closed');
  expect(wikiLink('a/b', 'x]] | [[y')).toBe('[[a/b|x y]]');
  expect(properties({ a: 'yes: "no"', b: null, c: 0, d: '2026-01-02', e: [], f: ['[[x]]'] })).toBe(
    '---\na: "yes: \\"no\\""\nc: 0\nd: 2026-01-02\nf:\n  - "[[x]]"\n---',
  );
});

it('turns the sample game into notes that all link up, without its spoiler', async () => {
  const journal = await open();
  await addSampleGame(journal);
  const files = await obsidianExport(journal, 'Press Pause');
  expect(files.games).toBe(1);
  expect(brokenLinks(files)).toEqual([]);
  expect(files.pictures.length).toBeGreaterThan(0);
  const everything = JSON.stringify(files);
  expect(everything).not.toContain('herself');
  expect(everything).not.toContain('Who put out the lanterns');

  const game = noteAt(files, '/Lantern Hollow (sample).md');
  expect(game).toContain('\nstars: 4\n');
  expect(game).toContain('\nprogress: 27.5\n');
  expect(game).toContain('The lanterns go out *one at a time*. Play this one **with headphones**.');
  expect(game).toContain('- [ ] Light the lanterns: Mill first, then the [[../../Games/');
  // A note is a file of its own, as it was written, and its links lead to files too.
  const market = noteAt(files, 'Notes/Night market.md');
  expect(market).toContain('> "Never pay the first price."');
  expect(market).toContain('/Characters/The lamplighter|The lamplighter]] buys spiders here');
  const orla = noteAt(files, 'Characters/Captain Orla.md');
  expect(orla).toContain('Characters/Night Watch|Night Watch]]: Leads');
  expect(orla).toContain('Shown by: [[../../../Games/');
  expect(noteAt(files, 'Maps/Lantern Hollow.md')).toContain('71% across, 30% down');
  expect(noteAt(files, 'Places/East Hall.md')).toContain('inside: "[[../../../Games/');
  expect(noteAt(files, 'Press Pause.md')).toContain('## Playing\n\n- [[./Games/');
  // The same journal gives the same files, so nothing is written twice for no reason.
  expect(await obsidianExport(journal, 'Press Pause')).toEqual(files);
  await journal.close();
});

it('leaves out every trace of what is hidden or deleted', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const placeId = await journal.places.add(gameId, { name: 'CANARY place', parentId: null, notes: null });
  const villain = await journal.people.add(gameId, { ...blankPerson, name: 'CANARY name', notes: 'CANARY' });
  const friend = await journal.people.add(gameId, { ...blankPerson, name: 'Tam', placeId, notes: 'CANARY' });
  await journal.connections.add(gameId, {
    ...blankConnection,
    fromId: friend,
    toId: villain,
    label: 'CANARY',
  });
  const list = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'todo',
    text: 'Get ready',
    placeId,
    personIds: [villain, friend],
    steps: [{ id: null, text: 'CANARY step', optional: false }],
  });
  const secret = await journal.entries.add({ ...blankEntry, gameId, kind: 'discovery', text: 'CANARY find' });
  await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Look', discoveryIds: [secret.id] });
  await journal.photos.add(gameId, { personId: villain, placeId: null, entryId: null }, jpeg);
  const photo = await journal.photos.add(gameId, { personId: null, placeId: null, entryId: null }, jpeg);
  await journal.photos.describe(photo, 'CANARY photo');
  const hide = (kind: Parameters<Journal['hidden']['set']>[1], id: string, parts: string[]) =>
    journal.hidden.set(gameId, kind, id, { parts, label: null });
  await hide('place', placeId, ['name']);
  await hide('person', villain, ['name']);
  await hide('person', friend, ['notes']);
  await hide('entry', list.id, ['steps']);
  await hide('entry', secret.id, ['text']);
  await hide('photo', photo, ['picture', 'description']);
  const { id: gone } = await journal.games.add({ title: 'CANARY game' });
  await journal.games.remove(gone);

  const files = await obsidianExport(journal, 'Press Pause');
  expect(JSON.stringify(files)).not.toContain('CANARY');
  expect(JSON.stringify(files)).not.toMatch(/hidden/i);
  expect(files.pictures).toEqual([]);
  expect(brokenLinks(files)).toEqual([]);
  expect(noteAt(files, 'Lantern Hollow.md')).toContain('- [ ] Get ready');
  await journal.close();
});

describe('exporting again', () => {
  const start = async () => {
    const journal = await open();
    const { id } = await journal.games.add({ title: 'Lantern Hollow' });
    await journal.games.setPhoto(id, 'cover', jpeg);
    const orla = await journal.people.add(id, { ...blankPerson, name: 'Orla', status: 'Calm' });
    const root = join(dirname(path()), 'vault', 'Press Pause');
    const disk = folderAt(root);
    const sync = async () => syncFolder(await obsidianExport(journal, 'Press Pause'), disk, tools(journal));
    const orlaPath = 'Games/Lantern Hollow/Characters/Orla.md';
    const edit = (details: Partial<typeof blankPerson>) =>
      journal.people.edit(id, orla, { ...blankPerson, name: 'Orla', status: 'Calm', ...details });
    return { journal, id, root, disk, sync, orlaPath, edit };
  };

  it('only writes what changed, and takes away what is gone', async () => {
    const { journal, root, disk, sync, orlaPath, edit } = await start();
    expect(await sync()).toEqual({ written: 4, kept: 0, copied: 0 });
    expect(await sync()).toEqual({ written: 0, kept: 0, copied: 0 });
    writeFileSync(join(root, 'Games', 'Lantern Hollow', 'Mine.md'), 'my own note');
    await edit({ name: 'Captain Orla' });
    expect((await sync()).copied).toBe(0);
    expect(await disk.read(orlaPath)).toBeNull();
    expect(await disk.read(orlaPath.replace('Orla', 'Captain Orla'))).toContain('Calm');
    expect(await disk.read('Games/Lantern Hollow/Mine.md')).toBe('my own note');
    await journal.close();
  });

  it('never loses what was written in Obsidian', async () => {
    const { journal, disk, sync, orlaPath, edit } = await start();
    await sync();
    const mine = `${await disk.read(orlaPath)}\nI trust her.`;
    await disk.write(orlaPath, mine);
    expect(await sync()).toEqual({ written: 0, kept: 1, copied: 0 });
    expect(await sync()).toEqual({ written: 0, kept: 1, copied: 0 });
    expect(await disk.read(orlaPath)).toBe(mine);

    await edit({ status: 'Angry' });
    expect(await sync()).toEqual({ written: 1, kept: 0, copied: 1 });
    expect(await disk.read(orlaPath)).toContain('Angry');
    expect(await disk.read(orlaPath.replace('.md', ' (my changes).md'))).toBe(mine);
    expect(await sync()).toEqual({ written: 0, kept: 0, copied: 0 });

    await disk.write(orlaPath, 'mine again');
    await edit({ name: 'Captain Orla' });
    expect((await sync()).kept).toBe(1);
    expect(await disk.read(orlaPath)).toBe('mine again');
    await journal.close();
  });

  it('carries on after it was cut short', async () => {
    const { journal, disk, sync, edit } = await start();
    await sync();
    await edit({ status: 'Angry' });
    const files = await obsidianExport(journal, 'Press Pause');
    let writes = 0;
    const full: Disk = {
      ...disk,
      write: async (file, text) => {
        if (++writes > 2) throw new Error('No room');
        await disk.write(file, text);
      },
    };
    await expect(syncFolder(files, full, tools(journal))).rejects.toThrow('No room');
    expect(await sync()).toMatchObject({ kept: 0, copied: 0 });
    await journal.close();
  });

  it('leaves files outside the folder alone, whatever the record says', async () => {
    const { journal, root, disk, sync } = await start();
    const outside = join(dirname(root), 'Diary.md');
    await disk.write('../Diary.md', 'private');
    await disk.write(
      recordFile,
      JSON.stringify({ version: 1, files: { '../Diary.md': [await digest('private')] } }),
    );
    await sync();
    expect(readFileSync(outside, 'utf8')).toBe('private');
    await disk.write(recordFile, 'not a record');
    expect(await sync()).toEqual({ written: 0, kept: 0, copied: 0 });
    await journal.close();
  });
});

it('makes a ZIP that a later export into the same folder recognizes', async () => {
  const journal = await open();
  await addSampleGame(journal);
  await journal.games.add({ title: 'ゼルダの伝説' });
  const files = await obsidianExport(journal, 'Press Pause');
  const pieces: Uint8Array[] = [];
  await zipExport(files, (bytes) => pieces.push(bytes.slice()), tools(journal));
  const zip = Buffer.concat(pieces);
  if (process.env.OBSIDIAN_ZIP) writeFileSync(process.env.OBSIDIAN_ZIP, zip);
  const unpacked = unzipSync(zip);
  expect(Object.keys(unpacked)).toHaveLength(files.notes.length + files.pictures.length + 1);
  const root = join(dirname(path()), 'vault');
  for (const [file, bytes] of Object.entries(unpacked)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), bytes);
  }
  expect(readFileSync(join(root, 'Press Pause/Games/ゼルダの伝説/ゼルダの伝説.md'), 'utf8')).toContain(
    'type: "game"',
  );
  expect(await syncFolder(files, folderAt(join(root, 'Press Pause')), tools(journal))).toEqual({
    written: 0,
    kept: 0,
    copied: 0,
  });
  await journal.close();
});

it('takes drawings along as pictures, and none of a note with something hidden', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const line = { ink: 'red' as const, width: 4, points: [0, 0, 90, 40] };
  const { id, entryId } = await journal.sketches.start(
    { gameId, entryId: null },
    { paper: 'dots', strokes: [line] },
  );
  await journal.sketches.finish(id, { name: 'Mill door', isNew: true, isOwnNote: true });
  const disk = folderAt(join(dirname(path()), 'vault'));
  const export_ = () => obsidianExport(journal, 'Press Pause');
  const first = await export_();
  const [picture] = first.pictures;
  expect(picture.path).toMatch(/Tidewatch\/Drawings\/Mill door .*\.svg$/);
  expect(noteAt(first, 'Mill door.md')).toContain(picture.path.split('/').at(-1));
  await syncFolder(first, disk, tools(journal));
  expect(await disk.read(picture.path)).toContain('<path d="M0 0L90 40"');

  // The new one takes the place of the old one.
  await journal.sketches.draw(id, { paper: 'dots', strokes: [line, { ...line, ink: 'text' }] });
  const second = await export_();
  await syncFolder(second, disk, tools(journal));
  expect(await disk.read(picture.path)).toBeNull();
  expect(await disk.read(second.pictures[0].path)).toContain('#1c1c1e');

  await journal.hidden.set(gameId, 'entry', entryId, { parts: ['drawings'], label: null });
  const third = await export_();
  expect(third.pictures).toEqual([]);
  expect(JSON.stringify(third)).not.toContain('.svg');
  await syncFolder(third, disk, tools(journal));
  expect(await disk.read(second.pictures[0].path)).toBeNull();
  await journal.close();
});
