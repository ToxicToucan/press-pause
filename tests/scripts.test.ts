import { toMarkdownFile } from '@/domain/writing/document';
import { blankEntry } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import {
  clockOf,
  hintFor,
  mainKinds,
  moreKinds,
  notesOf,
  partIdeas,
  partTitles,
  sayClock,
  scriptDocument,
  scriptKinds,
  secondsToSay,
  sizeOf,
  sizeOfAll,
  toScriptKind,
  type NoteSource,
  type ScriptKind,
  type SharePart,
} from '@/domain/writing/script';
import { openJournal, type Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());
const add = async (journal: Journal, gameId: string, text: string) =>
  (await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text })).id;
const names = async (journal: Journal, gameId: string) =>
  (await journal.scripts.find(gameId)).script?.parts.map(({ title }) => title);
const sharing = { gameTitle: 'Tidewatch', speed: 'normal' as const, leavesOut: [] as SharePart[] };

it('counts only what is said, and never the signs of Markdown', () => {
  const words = Array.from({ length: 75 }, () => 'lamp').join(' ');
  expect(secondsToSay(words, 'normal')).toBe(30);
  expect(secondsToSay(`# ${words}\n\n---\n\n- **lamp**`, 'normal')).toBe(30);
  expect(secondsToSay('', 'fast')).toBe(0);
  expect(secondsToSay(words, 'slow')).toBeGreaterThan(secondsToSay(words, 'fast'));
  expect([clockOf(216), clockOf(9), clockOf(4000)]).toEqual(['3:36', '0:09', '66:40']);
  expect([sayClock(61), sayClock(120), sayClock(0)]).toEqual(['1 minute 1 second', '2 minutes', '0 seconds']);
  const ideas = partIdeas({ kind: 'review', parts: [{ title: 'hook' }, { title: 'Point 1' }] });
  expect(ideas).toEqual(expect.arrayContaining(['Story', 'Point 2']));
  expect(ideas).not.toContain('Hook');
  expect(ideas).not.toContain('Point 1');
});

it('has a question for every part of every outline, and offers a part that was taken out again', () => {
  const kinds = Object.keys(scriptKinds) as ScriptKind[];
  expect([...mainKinds, ...moreKinds, 'blank'].sort()).toEqual([...kinds].sort());
  for (const kind of kinds) {
    const titles = partTitles(kind);
    expect(new Set(titles).size).toBe(titles.length);
    for (const [title, hint] of scriptKinds[kind].parts) expect(hintFor(title, kind)).toBe(hint);
    const left = titles.slice(1).map((title) => ({ title }));
    if (kind !== 'blank') expect(partIdeas({ kind, parts: left })[0]).toBe(titles[0]);
  }
  expect(hintFor('Ending', 'top')).not.toBe(hintFor('Ending', 'essay'));
  expect(hintFor('verdict ', 'top')).toBe(hintFor('Verdict', 'review'));
  expect(hintFor('Music', 'points')).toContain('few words');
  expect(toScriptKind('something newer')).toBe('blank');
});

it('counts points instead of time for someone who talks freely', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.scripts.start(gameId, 'points');
  const [first, second] = (await journal.scripts.find(gameId)).script!.parts;
  await journal.pages.write({ kind: 'script', id: first.id }, '- the lamps\n\n- who lights them?\n---');
  expect(sizeOf('- the lamps', 'points', 'normal')).toEqual({ shown: '1 point', said: '1 point' });
  await journal.pages.write({ kind: 'script', id: second.id }, 'the bell');
  const page = await journal.scripts.find(gameId);
  expect(sizeOfAll(page.script!, 'normal')).toBe('3 points');
  const shared = scriptDocument(page, sharing);
  expect(shared.name).toContain('Talking points');
  const file = toMarkdownFile(shared);
  expect(file).toContain('who lights them?');
  expect(file).not.toMatch(/\d:\d\d/);
});

it('starts a script, whose parts can be written, named, moved and removed', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  expect(await journal.scripts.find(gameId)).toEqual({ script: null, notes: [], scripts: [] });
  const id = await journal.scripts.start(gameId, 'review');
  expect(await names(journal, gameId)).toEqual(['Hook', 'Story', 'Gameplay', 'Look and sound', 'Verdict']);

  const parts = (await journal.scripts.find(gameId)).script!.parts;
  await journal.pages.write({ kind: 'script', id: parts[0].id }, 'The lights go *out*.');
  await journal.scripts.renamePart(parts[1].id, '  The   story ');
  await expect(journal.scripts.renamePart(parts[1].id, ' ')).rejects.toThrow('name');
  await journal.scripts.removePart(parts[2].id);
  const left = [parts[4], parts[0], parts[1], parts[3]].map((part) => part.id);
  await journal.scripts.orderParts(left);
  await journal.scripts.addPart(gameId, 'Music');
  expect(await names(journal, gameId)).toEqual(['Verdict', 'Hook', 'The story', 'Look and sound', 'Music']);
  await journal.scripts.restorePart(parts[2].id);
  expect(await names(journal, gameId)).toContain('Gameplay');

  await journal.scripts.remove(id);
  expect((await journal.trash.list()).map(({ kind, title }) => [kind, title])).toEqual([
    ['script', 'Review'],
  ]);
  await journal.scripts.start(gameId, 'essay');
  await journal.trash.erase('script', id);
  expect(JSON.stringify(JSON.parse(await journal.backup.create()))).not.toContain('The lights go');
});

it('keeps several scripts of one game apart, and opens the last one again', async () => {
  const journal = await open();
  const { scripts } = journal;
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const bell = { source: 'entry' as const, sourceId: await add(journal, gameId, 'The bell') };
  const mill = { source: 'entry' as const, sourceId: await add(journal, gameId, 'The mill') };
  const review = await scripts.start(gameId, 'review');
  const [hook] = (await scripts.find(gameId)).script!.parts;
  await journal.pages.write({ kind: 'script', id: hook.id }, 'The lights go out.');
  await scripts.addNotes(gameId, hook.id, [bell]);
  await scripts.addNotes(gameId, null, [mill]);

  const second = await scripts.start(gameId, 'review');
  const page = await scripts.find(gameId);
  expect(page.scripts.map(({ name }) => name)).toEqual(['Review', 'Review 2']);
  expect(page.script?.id).toBe(second);
  // What waits is for all of them. What is in a part of the other one isn't here.
  expect(page.notes.map(({ title }) => title)).toEqual(['The mill']);
  await scripts.addNotes(gameId, page.script!.parts[0].id, [bell]);
  await scripts.addPart(gameId, 'Music');
  await scripts.rename(second, '  Why the  lamps matter ');
  await expect(scripts.rename(second, ' ')).rejects.toThrow('Give the script a name');

  // A part says which script it is in, without opening it.
  expect((await scripts.find(gameId, hook.id)).script).toMatchObject({ id: review, name: 'Review' });
  expect((await scripts.find(gameId, hook.id)).script!.parts).toHaveLength(5);
  expect((await scripts.find(gameId)).script?.id).toBe(second);
  await scripts.open(review);
  expect((await scripts.find(gameId)).script?.parts[0].text).toBe('The lights go out.');
  await scripts.remove(review);
  expect((await scripts.find(gameId)).script?.name).toBe('Why the lamps matter');
  await journal.trash.restore('script', review);
  expect((await scripts.find(gameId)).script?.id).toBe(review);

  await journal.settings.set('scripts', 'on');
  await journal.pages.write({ kind: 'script', id: page.script!.parts[0].id }, 'Nobody says a word.');
  const text = await readableCopy(journal);
  expect(text).toContain('## Script: Review');
  expect(text).toContain('## Script: Why the lamps matter');
  const files = (await obsidianExport(journal, 'Test')).notes.filter(({ path: at }) =>
    at.includes(' - Script'),
  );
  expect(files.map(({ path: at }) => at.split('/').at(-1)!.replace('.md', ''))).toEqual([
    'Tidewatch - Script',
    'Tidewatch - Script Why the lamps matter',
  ]);
  expect(files.filter(({ text: words }) => words.includes('Saved for the script'))).toHaveLength(1);
});

it('keeps links to notes, which wait again when their part goes', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const bell = await add(journal, gameId, 'The **bell** rings');
  const mill = await add(journal, gameId, 'The mill');
  const { scripts } = journal;
  // Before there is a script.
  await scripts.addNotes(gameId, null, [{ source: 'entry', sourceId: bell }]);
  await scripts.addNotes(gameId, null, [{ source: 'entry', sourceId: bell }]);
  await scripts.start(gameId, 'blank');
  const [part] = (await scripts.find(gameId)).script!.parts;
  await scripts.addNotes(gameId, part.id, [
    { source: 'entry', sourceId: mill },
    { source: 'entry', sourceId: bell },
  ]);
  const { notes } = await scripts.find(gameId);
  expect(notes.map(({ title, partId }) => [title, partId])).toEqual([
    ['The bell rings', part.id],
    ['The mill', part.id],
  ]);
  await scripts.setUsed(notes[0].id, true);

  await scripts.removePart(part.id);
  expect(notesOf((await scripts.find(gameId)).notes, null)).toHaveLength(2);
  await scripts.restorePart(part.id);
  expect(notesOf((await scripts.find(gameId)).notes, part.id)).toMatchObject([
    { isUsed: true },
    { isUsed: false },
  ]);

  const before = await scripts.find(gameId);
  const taken = await scripts.takeOut(notes.map(({ id }) => id));
  expect((await scripts.find(gameId)).notes).toEqual([]);
  await scripts.putBack(taken);
  expect(await scripts.find(gameId)).toEqual(before);

  // A deleted note comes back with its place in the script. An erased one is gone from it too.
  await journal.entries.remove(bell);
  expect((await scripts.find(gameId)).notes).toHaveLength(1);
  await journal.entries.restore(bell);
  expect(await scripts.find(gameId)).toEqual(before);
  await journal.entries.remove(bell);
  await journal.trash.erase('entry', bell);
  expect((await scripts.find(gameId)).notes).toHaveLength(1);
  expect(await journal.entries.list(gameId)).toHaveLength(1);
});

it('never lets what is hidden out, unless the player asks for it', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const secret = await add(journal, gameId, 'Orla did it');
  const half = (
    await journal.entries.add({
      ...blankEntry,
      gameId,
      kind: 'note',
      text: 'The lamps',
      details: 'Orla again',
    })
  ).id;
  await journal.hidden.set(gameId, 'entry', secret, { parts: ['text'], label: 'Who did it' });
  await journal.hidden.set(gameId, 'entry', half, { parts: ['details'], label: null });
  await journal.scripts.start(gameId, 'blank');
  const [part] = (await journal.scripts.find(gameId)).script!.parts;
  await journal.scripts.addNotes(gameId, part.id, [
    { source: 'entry', sourceId: secret },
    { source: 'entry', sourceId: half },
  ]);
  const page = await journal.scripts.find(gameId);
  expect(page.notes.map(({ title }) => title)).toEqual(['Who did it', 'The lamps']);
  expect(JSON.stringify(page)).not.toContain('Orla');
  const file = toMarkdownFile(scriptDocument(page, sharing));
  expect(file).toContain('- [ ] The lamps (Note)');
  expect(file).not.toMatch(/Orla|Who did it/);
  const whole = toMarkdownFile(scriptDocument(await journal.scripts.findWhole(gameId), sharing));
  expect(whole).toContain('Orla did it');
  expect(whole).toContain('Orla again');

  const files = JSON.stringify((await obsidianExport(journal, 'Test')).notes);
  expect(files).toContain('Script');
  expect(files).not.toMatch(/Orla|Who did it/);
});

it('makes one file with times, notes and what still waits', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const orla = await journal.people.add(gameId, { ...blankPerson, name: 'Orla', notes: 'Never\nsmiles' });
  await journal.games.setStatus(gameId, { review: 'A lamp of a game' });
  await journal.scripts.start(gameId, 'review');
  const [hook] = (await journal.scripts.find(gameId)).script!.parts;
  await journal.pages.write({ kind: 'script', id: hook.id }, 'One two *three* four five');
  await journal.scripts.addNotes(gameId, hook.id, [{ source: 'person', sourceId: orla }]);
  await journal.scripts.addNotes(gameId, null, [{ source: 'game', sourceId: gameId }]);
  const page = await journal.scripts.find(gameId);
  expect(toMarkdownFile(scriptDocument(page, sharing))).toBe(`# Tidewatch

## Hook (0:02)

One two *three* four five

**Notes to use**

- [ ] Orla (Character)
  Never smiles

## Saved for the script

- [ ] A lamp of a game (Your review)
`);
  const onlyScript = scriptDocument(page, { ...sharing, leavesOut: ['notes', 'saved'] });
  expect(onlyScript.sections).toEqual([{ label: 'Hook (0:02)', text: 'One two *three* four five' }]);
  expect(await readableCopy(journal, gameId)).toContain('### Hook\n\nOne two *three* four five');
});

it('belongs to the game, so another playthrough finds the same script', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const bell = await add(journal, gameId, 'The bell');
  await journal.scripts.addNotes(gameId, null, [{ source: 'entry', sourceId: bell }]);
  await journal.scripts.start(gameId, 'blank');
  const { id: run, before } = await journal.playthroughs.start(gameId, {
    kind: 'replay',
    name: null,
    keepLinks: false,
  });
  expect(await journal.scripts.find(gameId)).toMatchObject({
    script: { kind: 'blank' },
    notes: [{ title: 'The bell', canOpen: false, about: 'Note, another playthrough' }],
  });
  await journal.playthroughs.switchTo(before);
  expect((await journal.scripts.find(gameId)).notes[0].canOpen).toBe(true);
  await journal.playthroughs.remove(run);
});

it('goes into a backup, follows new names, and is found only while scripts are on', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const bell = await add(journal, gameId, 'The bell');
  await journal.scripts.start(gameId, 'blank');
  const [part] = (await journal.scripts.find(gameId)).script!.parts;
  await journal.pages.write({ kind: 'script', id: part.id }, 'Hear [[The bell]]');
  await journal.entries.edit(bell, { ...blankEntry, text: 'The gong' });
  expect((await journal.scripts.find(gameId)).script!.parts[0].text).toBe('Hear [[The gong]]');

  const found = async () => (await journal.search.records()).filter(({ kind }) => kind === 'script');
  expect(await found()).toEqual([]);
  expect((await journal.pages.count())[gameId]).toBe(1);
  await journal.settings.set('scripts', 'on');
  expect(await found()).toMatchObject([{ id: part.id, title: 'Part 1', texts: ['Hear [[The gong]]', null] }]);
  expect((await journal.pages.count())[gameId]).toBe(2);

  await journal.scripts.addNotes(gameId, part.id, [{ source: 'entry' as NoteSource, sourceId: bell }]);
  const saved = await journal.scripts.find(gameId);
  const backup = await journal.backup.create();
  await journal.scripts.remove(saved.script!.id);
  await journal.backup.restore(backup);
  expect(await journal.scripts.find(gameId)).toEqual(saved);

  await journal.games.remove(gameId);
  await journal.trash.erase('game', gameId);
  expect(JSON.parse(await journal.backup.create()).counts).toMatchObject({
    scripts: 0,
    script_parts: 0,
    script_notes: 0,
  });
});
