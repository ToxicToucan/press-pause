import { posix } from 'node:path';

import { blankEntry } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import {
  flat,
  followLink,
  markOf,
  mergeProperties,
  propertyOf,
  readFile,
  readLinks,
  withoutTitle,
  withTitle,
  writeFile,
} from '@/domain/files/vault-page';
import { syncFolder } from '@/storage/folder-sync';
import { openJournal, type Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { addSampleGame } from '@/storage/sample';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { makeVault } from './made-up-vault';

const path = useTemporaryJournalPath();
const folder = 'Press Pause';
let journal: Journal;
beforeEach(async () => {
  journal = await openJournal(openNodeDriver(path()), fakeTools());
});
afterEach(() => journal.close());

const note = (gameId: string, text: string, more = {}) =>
  journal.entries.add({ ...blankEntry, kind: 'note', gameId, text, ...more });
const textsOf = async (gameId: string) => (await journal.entries.list(gameId)).map(({ text }) => text).sort();
const quiet = {
  received: 0,
  arrived: [],
  welcomed: 0,
  doubled: 0,
  written: 0,
  held: [],
  refused: [],
  waiting: 0,
  isGone: false,
};

describe('a file', () => {
  it('comes apart and goes together again', () => {
    const parts = {
      properties: '---\ntype: "note"\n---',
      before: 'One\n\ntwo',
      block: '- a',
      after: 'three',
    };
    expect(readFile(writeFile(parts))).toEqual(parts);
    expect(readFile(writeFile(parts).replace(/\n/g, '\r\n'))).toEqual(parts);
    expect(readFile('just words\n---\nmore')).toEqual({
      properties: '',
      before: 'just words\n---\nmore',
      block: '',
      after: '',
    });
    // Its last line is gone, so nobody knows what is whose.
    const cut = writeFile(parts).replace('%% app: end %%', '');
    expect(readFile(cut)).toMatchObject({ before: 'One\n\ntwo', block: '- a\n\n\n\nthree', after: '' });
  });

  it('keeps what the player adds to the properties', () => {
    const known = new Set(['type', 'aliases', 'stage', 'found']);
    const ours = '---\ntype: "note"\naliases:\n  - "Ana: the first"\nfound: 2026-01-01\n---';
    const theirs =
      "---\ntype: note\naliases: ['Ana: the first', Annie]\nfound: 2026-01-01\nstage: old\ntags:\n  - boss\n  - late\nrating: 5\n---";
    const merged = mergeProperties(ours, theirs, known);
    expect(merged).toBe(
      '---\ntype: "note"\naliases:\n  - "Ana: the first"\n  - "Annie"\nfound: 2026-01-01\ntags:\n  - boss\n  - late\nrating: 5\n---',
    );
    // Written another way, but it says the same.
    const tidied = merged.replaceAll('"', '');
    const same = tidied.replace('- Ana: the first', "- 'Ana: the first'");
    expect(mergeProperties(ours, same, known)).toBe(same);
    expect(propertyOf('---\n"journal-id": entry/1\n---', 'journal-id')).toBe('entry/1');
    expect(propertyOf('', 'journal-id')).toBeNull();
  });

  it('reads links back as names', () => {
    const names: Record<string, string> = {
      'Games/A/Characters/Ana': 'Ana',
      'Games/A/Places/Hall 2': 'Hall?',
    };
    const read = (text: string) =>
      readLinks(text, (to) => names[followLink('Games/A/Notes/x.md', to) ?? ''] ?? null);
    expect(read('[[../Characters/Ana|ana]] and [[../Characters/Ana|her]]')).toBe('[[ana]] and [[Ana|her]]');
    expect(read('[[../Places/Hall 2|Hall?]] [[../Characters/Ana#Past|Ana]]')).toBe(
      '[[Hall?]] [[Ana#Past|Ana]]',
    );
    expect(read('![[../Characters/Ana]] [[Elsewhere]] [[../../../../out|x]]')).toBe(
      '![[../Characters/Ana]] [[Elsewhere]] [[../../../../out|x]]',
    );
  });

  it('leaves out a title that is the name of the file', () => {
    for (const text of ['A\nb', 'A\n\n  b', 'A\n \n\nb', 'A']) {
      expect(withTitle('A', withoutTitle(text), text)).toBe(text);
    }
    expect(withTitle('A', 'b')).toBe('A\n\nb');
  });

  it('knows a part of the app by what it says', () => {
    expect(flat('- [x] [[../a/B|B]]  now')).toBe(flat('- [ ] [[c/d|B]] now'));
    expect(flat('- [[a|B]]')).not.toBe(flat('- [[a|C]]'));
    expect(markOf('ab')).not.toBe(markOf('ba'));
  });
});

/** A game with a bit of everything that has words. */
async function fill() {
  const game = await journal.games.add({ title: 'Hollow: Night' });
  const door = await note(game.id, 'Blue door\n\nIt needs a [[Rusty key]]. Ask [[Ana|her]].');
  const key = await note(game.id, 'Rusty key', { discoveryType: 'item' });
  const long = await note(game.id, 'Who took it?\nSee [[Ana]].', {
    kind: 'discovery',
    details: 'A detail',
    needs: 'A lamp',
  });
  const ana = await journal.people.add(game.id, { ...blankPerson, name: 'Ana', notes: 'Lives in [[Hall]].' });
  const hall = await journal.places.add(game.id, { name: 'Hall', parentId: null, notes: null });
  await journal.games.setNotes(game.id, 'My page about [[Ana]].');
  const loose = await journal.inbox.add('A stray thought');
  return { game, door, key, long, ana, hall, loose };
}

it('puts a journal in the folder, and is quiet after that', async () => {
  const { game } = await fill();
  const { sync, vault, disk } = makeVault(() => journal);
  expect(await sync()).toMatchObject({ received: 0, welcomed: 0, doubled: 0, refused: [] });
  expect(vault.names()).toEqual([
    'Games/Hollow Night/Characters/Ana.md',
    'Games/Hollow Night/Hollow Night - Game notes.md',
    'Games/Hollow Night/Hollow Night.md',
    'Games/Hollow Night/Notes/Blue door.md',
    'Games/Hollow Night/Notes/Rusty key.md',
    'Games/Hollow Night/Notes/Who took it.md',
    'Games/Hollow Night/Places/Hall.md',
    'Not sorted yet/A stray thought.md',
    'Press Pause.md',
  ]);
  const door = readFile(vault.read('Blue door'));
  expect(door.before).toBe('It needs a [[./Rusty key|Rusty key]]. Ask [[../Characters/Ana|her]].');
  expect(door.block).toBe('');
  expect(readFile(vault.read('Who took it'))).toMatchObject({
    before: expect.stringMatching(/^Who took it\?\nSee \[\[.*\|Ana\]\]\.$/),
    block: 'A detail\n\n**Needs:** A lamp',
  });
  expect(vault.read('Hollow Night')).toContain('Hollow: Night');

  // The files it wrote are read once more, and then not again.
  expect(await sync()).toEqual(quiet);
  vault.writes.length = 0;
  const { reads } = vault;
  expect(await sync()).toEqual(quiet);
  expect([vault.reads, vault.writes]).toEqual([reads, []]);
  expect(await textsOf(game.id)).toContain('Blue door\n\nIt needs a [[Rusty key]]. Ask [[Ana|her]].');
  expect((await disk.list()).files.length).toBeGreaterThan(5);
});

it('brings back what was written in Obsidian, word for word', async () => {
  const { game, door, long, ana, hall, loose } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  vault.change('Blue door', 'It needs a', '# Heading\n\nIt really needs a');
  vault.put(
    vault.at('Who took it'),
    `${vault.read('Who took it')}\nAdded at the end, <b>bold</b> [[Hall]].\n`,
  );
  vault.change('Ana', 'Lives in', 'Lived in');
  vault.put(vault.at('Hall'), `${vault.read('Hall')}\nCold.\n`);
  vault.change('Hollow Night - Game notes', 'My page', 'Our page');
  vault.put(vault.at('A stray thought'), `${vault.read('A stray thought')}\n- [ ] sort it\n`);
  vault.writes.length = 0;
  expect(await sync()).toMatchObject({ received: 6, doubled: 0, welcomed: 0 });
  expect((await journal.entries.find(door.id))!.text).toBe(
    'Blue door\n\n# Heading\n\nIt really needs a [[Rusty key]]. Ask [[Ana|her]].',
  );
  expect((await journal.entries.find(long.id))!.text).toBe(
    'Who took it?\nSee [[Ana]].\n\nAdded at the end, <b>bold</b> [[Hall]].',
  );
  expect((await journal.people.list(game.id)).find(({ id }) => id === ana)!.notes).toBe('Lived in [[Hall]].');
  expect((await journal.places.list(game.id)).find(({ id }) => id === hall)!.notes).toBe('Cold.');
  expect(await journal.games.findNotes(game.id)).toBe('Our page about [[Ana]].');
  expect((await journal.inbox.list()).find(({ id }) => id === loose)!.text).toBe(
    'A stray thought\n\n- [ ] sort it',
  );
  // What the player wrote is left alone.
  expect(vault.writes).toEqual([]);
  expect(await sync()).toEqual(quiet);
});

it('sends what was written in the app', async () => {
  const { game, door } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  await journal.pages.write({ kind: 'entry', id: door.id }, 'Blue door\n\nOpen now.');
  await note(game.id, 'A new one\n\nwith words');
  await journal.games.add({ title: 'Another' });
  expect(await sync()).toMatchObject({ received: 0, doubled: 0, welcomed: 0 });
  expect(readFile(vault.read('Blue door')).before).toBe('Open now.');
  expect(readFile(vault.read('A new one')).before).toBe('with words');
  expect(vault.names()).toContain('Games/Another/Another.md');
});

it('keeps both versions of a note that changed on both sides', async () => {
  const { game, door } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  await journal.pages.write({ kind: 'entry', id: door.id }, 'Blue door\n\nFrom the app.');
  vault.change('Blue door', 'It needs', 'In Obsidian it needs');
  expect(await sync()).toMatchObject({ doubled: 1, received: 0 });
  expect(await textsOf(game.id)).toEqual(
    expect.arrayContaining([
      'Blue door\n\nFrom the app.',
      'Blue door (from Obsidian)\n\nIn Obsidian it needs a [[Rusty key]]. Ask [[Ana|her]].',
    ]),
  );
  expect(readFile(vault.read('Blue door')).before).toBe('From the app.');
  expect(vault.read('Blue door (from Obsidian)')).toContain('In Obsidian it needs');
  expect(await sync()).toEqual(quiet);

  // The same change on both sides is no trouble.
  await journal.pages.write({ kind: 'entry', id: door.id }, 'Blue door\n\nSame.');
  vault.change('Blue door', 'From the app.', 'Same.');
  expect(await sync()).toMatchObject({ doubled: 0 });
  expect(await sync()).toEqual(quiet);
});

it('keeps a note that changed on both sides twice, and not again each time, after another playthrough began', async () => {
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const { id: lamp } = await note(id, 'The lamp');
  const vault = makeVault(() => journal);
  await vault.sync();
  const at = vault.names().find((name) => name.endsWith('/The lamp.md'))!;
  vault.put(at, `${vault.files.get(at)!.text}\nIt is lit\n`);
  await journal.entries.edit(lamp, { ...blankEntry, text: 'The lamp\n\nIt is out' });
  await journal.playthroughs.start(id, { kind: 'replay', name: 'Again', keepLinks: false });
  expect(await vault.sync()).toMatchObject({ doubled: 1 });
  expect(await vault.sync()).toEqual(quiet);
  expect(await textsOf(id)).toEqual(['The lamp (from Obsidian)\n\nIt is lit']);
  expect((await journal.keptFiles.find({ kind: 'entry', id: lamp }))?.text).toBe('The lamp\n\nIt is out');
});

it('makes notes, characters and places of new files', async () => {
  const { game } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  const inside = 'Games/Hollow Night/';
  vault.put(`${inside}Notes/Lamp.md`, 'Under the stairs of [[Hall]].');
  vault.put(`${inside}Loose idea.md`, '');
  vault.put(`${inside}My own/Deep.md`, '---\ntags: [x]\n---\n# Deep\ntext');
  vault.put(`${inside}Untitled.md`, '');
  vault.put(`${inside}Characters/Bo.md`, 'A smith.');
  vault.put(`${inside}Places/Cellar.md`, '');
  vault.put('Quick.md', 'by itself');
  vault.put('Games/Unknown game/x.md', 'stays');
  vault.put('Somewhere/x2.md', 'stays');
  expect(await sync()).toMatchObject({ welcomed: 6, doubled: 0, refused: [] });
  expect(await textsOf(game.id)).toEqual(
    expect.arrayContaining(['Lamp\n\nUnder the stairs of [[Hall]].', 'Loose idea', '# Deep\ntext']),
  );
  expect((await journal.people.list(game.id)).map(({ name, notes }) => [name, notes])).toContainEqual([
    'Bo',
    'A smith.',
  ]);
  expect((await journal.places.list(game.id)).map(({ name }) => name)).toContain('Cellar');
  expect((await journal.inbox.list()).map(({ text }) => text)).toContain('Quick\n\nby itself');
  // They stay where the player put them, with their tags.
  expect(vault.at('Deep')).toBe(`${inside}My own/Deep.md`);
  expect(vault.read('Deep')).toMatch(/tags: \[x\][\s\S]*# Deep\ntext\n$/);
  expect(vault.read('Lamp')).toContain('journal-id');
  expect(vault.files.get('Games/Unknown game/x.md')!.text).toBe('stays');
  expect(await sync()).toMatchObject({ welcomed: 0, received: 0, doubled: 0 });
  expect(await sync()).toEqual(quiet);
});

it('follows other names and other folders', async () => {
  const { game, door, ana } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  const inside = 'Games/Hollow Night/';
  vault.move(`${inside}Notes/Blue door.md`, `${inside}Doors/Red door.md`);
  vault.move(`${inside}Characters/Ana.md`, `${inside}Characters/Anna.md`);
  // Obsidian changes the links by itself.
  for (const [name, { text }] of [...vault.files]) {
    if (text.includes('Characters/Ana|'))
      vault.put(name, text.replaceAll('Characters/Ana|', 'Characters/Anna|'));
  }
  expect(await sync()).toMatchObject({ doubled: 0, welcomed: 0 });
  expect((await journal.entries.find(door.id))!.text).toBe(
    'Red door\n\nIt needs a [[Rusty key]]. Ask [[Anna|her]].',
  );
  expect((await journal.people.list(game.id)).find(({ id }) => id === ana)!.name).toBe('Anna');
  expect(await textsOf(game.id)).toHaveLength(3);
  expect(vault.names().filter((name) => /Ana|Blue|changes/.test(name))).toEqual([]);
  expect(vault.at('Red door')).toBe(`${inside}Doors/Red door.md`);
  await sync();
  expect(await sync()).toEqual(quiet);

  // And the other way around: a game with another name takes its folder along.
  await journal.games.edit(game.id, { ...(await journal.games.find(game.id))!, title: 'Bright' });
  await sync();
  expect(vault.names().filter((name) => name.includes('Hollow'))).toEqual([]);
  expect(vault.at('Red door')).toBe('Games/Bright/Doors/Red door.md');
  await sync();
  expect(await sync()).toEqual(quiet);

  // A folder the player gave another name stays, and the game keeps its own.
  for (const name of [...vault.files.keys()]) {
    if (name.startsWith('Games/Bright/')) vault.move(name, name.replace('Games/Bright/', 'Games/My Bright/'));
  }
  expect(await sync()).toMatchObject({ doubled: 0, welcomed: 0 });
  expect((await journal.games.find(game.id))!.title).toBe('Bright');
  expect(vault.names().filter((name) => name.startsWith('Games/Bright/'))).toEqual([]);
});

it('never deletes in the app because a file is missing, empty or still on its way', async () => {
  const { game, door } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  const before = await textsOf(game.id);
  const at = vault.at('Blue door');
  const { text } = vault.files.get(at)!;
  vault.files.delete(at);
  vault.waiting.push(at);
  expect(await sync()).toMatchObject({ waiting: 1, received: 0, welcomed: 0 });
  expect(vault.files.has(at)).toBe(false);
  vault.waiting.length = 0;
  vault.put(at, text);
  await sync();
  vault.put(at, '');
  await sync();
  expect(vault.read('Blue door')).toContain('It needs a');
  // Not a text any more.
  vault.change('Who took it', 'took', 't\uFFFD\uFFFD');
  expect(await sync()).toMatchObject({ refused: ['Who took it'], received: 0 });
  vault.files.clear();
  expect(await sync()).toEqual({ ...quiet, isGone: true });
  expect(vault.files.size).toBe(0);
  await sync({ startsOver: true });
  expect(vault.read('Blue door')).toContain('It needs a');
  expect(await textsOf(game.id)).toEqual(before);
  expect((await journal.entries.find(door.id))!.text).toContain('It needs a');
});

it('takes away what was deleted in the app, but never words that only the folder has', async () => {
  const { game, door, key } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  await journal.entries.remove(door.id);
  await journal.entries.remove(key.id);
  await journal.trash.erase('entry', key.id);
  vault.change('Blue door', 'It needs', 'Still needs');
  expect(await sync()).toMatchObject({ welcomed: 1 });
  expect(vault.names().filter((name) => name.includes('Rusty'))).toEqual([]);
  expect(await textsOf(game.id)).toEqual([
    expect.stringMatching(/^Blue door\n\nStill needs/),
    'Who took it?\nSee [[Ana]].',
  ]);
  await sync();
  expect(await sync()).toEqual(quiet);
});

it('leaves hidden things out and never writes over them', async () => {
  const { game, door, ana } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  await journal.hidden.set(game.id, 'entry', door.id, { parts: ['text'], label: 'A door' });
  await journal.hidden.set(game.id, 'person', ana, { parts: ['notes'], label: null });
  await sync();
  expect(vault.names().filter((name) => name.includes('Blue'))).toEqual([]);
  expect([...vault.files.values()].some(({ text }) => /Lives in|It needs a|Blue door/.test(text))).toBe(
    false,
  );
  vault.put(vault.at('Ana'), `${vault.read('Ana')}\nWritten without seeing the rest.\n`);
  expect(await sync()).toMatchObject({ doubled: 1 });
  expect((await journal.people.reveal(game.id, ana))!.notes).toBe('Lives in [[Hall]].');
  expect(await textsOf(game.id)).toContainEqual('Ana (from Obsidian)\n\nWritten without seeing the rest.');
  expect(await sync()).toEqual(quiet);
});

it('takes other names out of a file once they are changed in the app, and keeps the ones the player added', async () => {
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const ana = { ...blankPerson, name: 'Ana', aliases: ['The heir'], officialName: 'Queen Ana' };
  await journal.people.add(id, ana);
  const [{ id: person }] = await journal.people.list(id);
  const { sync, vault } = makeVault(() => journal);
  await sync();
  vault.change('Ana', '  - "The heir"', '  - "The heir"\n  - "Annie"');
  await journal.people.edit(id, person, { ...ana, aliases: ['The thief'] });
  await sync();
  expect(vault.read('Ana')).toMatch(/"The thief"\n {2}- "Annie"\n/);
  expect(vault.read('Ana')).not.toContain('The heir');
  // Words from Obsidian in the same round don't make the app forget which names were its own.
  vault.put(vault.at('Ana'), `${vault.read('Ana')}\nSeen at the pier.\n`);
  await journal.people.edit(id, person, { ...ana, aliases: [] });
  expect(await sync()).toMatchObject({ received: 1 });
  expect(vault.read('Ana')).toMatch(/"Queen Ana"\n {2}- "Annie"\n[^]*Seen at the pier\./);
  expect(vault.read('Ana')).not.toContain('The thief');
  expect(await sync()).toEqual(quiet);
});

it('waits while a page is being written in the app', async () => {
  const { door, long } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  vault.change('Blue door', 'It needs', 'Obsidian says it needs');
  vault.change('Who took it', 'See', 'Go and see');
  await journal.drafts.set(`write/x/${long.id}`, { text: 'half' });
  expect(await sync({ isOpen: ({ id }) => id === door.id })).toMatchObject({ received: 0, doubled: 0 });
  expect(vault.read('Blue door')).toContain('Obsidian says');
  // The form is saved, so now there are two.
  await journal.pages.write({ kind: 'entry', id: door.id }, 'Blue door\n\nThe form says.');
  await journal.drafts.clear(`write/x/${long.id}`);
  expect(await sync()).toMatchObject({ received: 1, doubled: 1 });
  expect((await journal.entries.find(long.id))!.text).toContain('Go and see');
});

it('keeps changes in the parts that the app writes', async () => {
  const { sync, vault } = makeVault(() => journal);
  const { game } = await fill();
  await sync();
  vault.change('Who took it', 'A lamp', 'A bright lamp');
  vault.put(
    vault.at('Hollow Night'),
    `My intro\n\n${vault.read('Hollow Night')}`.replace(/^My intro\n\n(---[\s\S]*?\n---)/, '$1\n\nMy intro'),
  );
  await journal.entries.add({ ...blankEntry, kind: 'todo', gameId: game.id, text: 'Find it' });
  expect(await sync()).toMatchObject({ doubled: 1 });
  expect(vault.read('Who took it (my changes)')).toContain('A bright lamp');
  expect(vault.read('Who took it (my changes)')).not.toContain('journal-id');
  expect(vault.read('Who took it')).toContain('A lamp');
  expect(vault.read('Hollow Night')).toContain('Find it');
  expect(readFile(vault.read('Hollow Night')).before).toBe('My intro');
  await sync();
  expect(await sync()).toEqual(quiet);
});

it('takes over a folder from an export', async () => {
  const { game } = await fill();
  const { sync, vault, disk } = makeVault(() => journal);
  await syncFolder(await obsidianExport(journal, folder), disk, { digest, findPicture: async () => null });
  vault.change('Rusty key', 'type:', 'mine: 1\ntype:');
  expect(await sync()).toMatchObject({ welcomed: 0, doubled: 1 });
  expect(vault.names().filter((name) => name.includes('changes'))).toEqual([
    'Games/Hollow Night/Notes/Rusty key (my changes).md',
  ]);
  expect(await textsOf(game.id)).toHaveLength(3);
  await sync();
  expect(await sync()).toEqual(quiet);
});

it('sorts out an older journal and a newer folder', async () => {
  const { game, door } = await fill();
  const { sync, vault } = makeVault(() => journal);
  await sync();
  const backup = await journal.backup.create();
  await journal.pages.write({ kind: 'entry', id: door.id }, 'Blue door\n\nNewer words.');
  await note(game.id, 'Made after the backup');
  await sync();
  await journal.backup.restore(backup);
  expect((await journal.entries.find(door.id))!.text).toContain('It needs a');
  await sync();
  expect((await journal.entries.find(door.id))!.text).toBe('Blue door\n\nNewer words.');
  expect(await textsOf(game.id)).toContain('Made after the backup');
  expect(await textsOf(game.id)).toHaveLength(4);
});

it('keeps several scripts of a game, each with its parts', async () => {
  await journal.settings.set('scripts', 'on');
  const game = await journal.games.add({ title: 'Hollow Bay' });
  await journal.scripts.start(game.id, 'review');
  const second = await journal.scripts.start(game.id, 'essay');
  const { sync, vault } = makeVault(() => journal);
  await sync();
  const inGame = () => [...vault.files.keys()].filter((name) => /Hollow Bay - Script/.test(name)).sort();
  expect(inGame()).toEqual([
    'Games/Hollow Bay/Hollow Bay - Script Video essay.md',
    'Games/Hollow Bay/Hollow Bay - Script.md',
  ]);
  expect(await sync()).toEqual(quiet);
  await journal.scripts.rename(second, 'Why the bay floods');
  await sync();
  expect(inGame()[0]).toBe('Games/Hollow Bay/Hollow Bay - Script Why the bay floods.md');
  expect(inGame()).toHaveLength(2);
  expect(await sync()).toEqual(quiet);
});

it('holds the whole sample game, scripts and pictures too', async () => {
  await addSampleGame(journal);
  await journal.settings.set('scripts', 'on');
  const { sync, vault } = makeVault(() => journal);
  expect(await sync()).toMatchObject({ doubled: 0, welcomed: 0, received: 0, refused: [] });
  await sync();
  expect(await sync()).toEqual(quiet);
  expect([...vault.files.keys()].some((name) => name.endsWith('.jpg'))).toBe(true);
  // Every link leads to a file.
  const names = new Set(vault.files.keys());
  const broken = [...vault.files].flatMap(([from, { text }]) =>
    from.endsWith('.md')
      ? [...text.matchAll(/\[\[(\.\.?\/[^\]|#]+)/g)]
          .map(([, target]) => posix.join(posix.dirname(from), target))
          .filter((target) => !names.has(target) && !names.has(`${target}.md`))
      : [],
  );
  expect(broken).toEqual([]);
});
