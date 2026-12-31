import {
  entryDocument,
  personDocument,
  placeDocument,
  textDocument,
  toHtml,
  toMarkdownFile,
  toTextFile,
} from '@/domain/writing/document';
import { blankPerson } from '@/domain/world/person';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools('id'));

const note = `# The old mill
It turns **only at _night_**, says [[Mira]].
See [the map](https://example.com/map).

- Bring oil
  - and a lamp
- [x] Find the key
2. Go down

> Beware
---
\`\`\`
5 * 3 * 1
\`\`\``;

const bodyOf = (html: string) => html.slice(html.indexOf('<body>'));

it('keeps Markdown as it was typed, and writes text without its signs', () => {
  const document = textDocument(note);
  expect(document.name).toBe('The old mill');
  expect(toMarkdownFile(document)).toBe(`${note}\n`);
  expect(toTextFile(document)).toBe(`The old mill
It turns only at night, says Mira.
See the map (https://example.com/map).

- Bring oil
  - and a lamp
[x] Find the key
2. Go down

> Beware
-----
5 * 3 * 1
`);
});

it('draws the formatting for a PDF', () => {
  const body = bodyOf(toHtml(textDocument(note, { about: 'Tidewatch · Note' })));
  expect(body).toContain('<div class="about">Tidewatch · Note</div>');
  expect(body).toContain('<h1>The old mill</h1>');
  expect(body).toContain('<strong>only at </strong><strong><em>night</em></strong>, says Mira.<br>See');
  expect(body).toContain('<a href="https://example.com/map">the map</a>');
  expect(body).toContain('margin-left:18pt"><span class="mark">•</span><span class="words">and a lamp');
  expect(body).toContain('<span class="box">✓</span></span><span class="words">Find the key');
  expect(body).toContain('<span class="mark">2.</span><span class="words">Go down');
  expect(body).toContain('<blockquote>Beware</blockquote>');
  expect(body).toContain('<pre><code>5 * 3 * 1</code></pre>');
  expect(body).not.toMatch(/\*\*|\[\[/);
});

it('never lets typed words become part of the page', () => {
  const typed = '<script>alert(1)</script> & "x" https://example.com/?a="><img/src=x>';
  const html = toHtml(textDocument(typed, { title: '</title><b>', about: '<i>' }));
  expect(html).not.toMatch(/<script|<img|<b>|<i>/);
  expect(bodyOf(html)).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;');
});

it('puts everything about a note in the file, and what is hidden in none', async () => {
  const journal = await open();
  const { id: gameId, title: gameTitle } = await journal.games.add({
    title: 'Tidewatch',
  });
  const lamp = await journal.entries.add({
    gameId,
    kind: 'discovery',
    discoveryType: 'item',
    text: 'Lamp of the ferryman',
  });
  const steps = [
    { id: null, text: 'Find oil', optional: false },
    { id: null, text: 'Ask Oren', optional: true },
  ];
  const todo = await journal.entries.add({
    gameId,
    kind: 'todo',
    text: 'Light the tower',
    details: 'At **night**',
    steps,
  });
  const code = await journal.entries.add({
    gameId,
    kind: 'discovery',
    discoveryType: 'code',
    text: '*12*``34',
  });
  const door = await journal.entries.add({
    gameId,
    kind: 'discovery',
    discoveryType: 'mystery',
    text: 'The shut door',
    solution: 'Oren did it',
    discoveryIds: [lamp.id],
  });
  const fileOf = async (id: string) => {
    const all = await journal.entries.list(gameId);
    return entryDocument(
      all.find((entry) => entry.id === id)!,
      { all, tabs: [], gameTitle },
    );
  };
  expect((await fileOf(todo.id))!.about).toMatch(/^Tidewatch · To-do · /);
  expect(toMarkdownFile((await fileOf(todo.id))!)).toBe(
    '- [ ] Light the tower\n\n## More about it\n\nAt **night**\n\n## Steps\n\n- [ ] Find oil\n- [ ] Ask Oren (optional)\n',
  );
  // In a code every sign counts.
  expect(toMarkdownFile((await fileOf(code.id))!)).toBe('```\n*12*``34\n```\n');
  expect(toTextFile((await fileOf(code.id))!)).toBe('*12*``34\n');
  expect(bodyOf(toHtml((await fileOf(code.id))!))).toContain('<pre>*12*``34</pre>');
  expect(toTextFile((await fileOf(door.id))!)).toMatch(/ferryman[^]*Oren did it/);

  await journal.hidden.set(gameId, 'entry', door.id, {
    parts: ['solution'],
    label: null,
  });
  await journal.hidden.set(gameId, 'entry', lamp.id, {
    parts: ['text'],
    label: 'Something',
  });
  expect(await fileOf(lamp.id)).toBeNull();
  // Neither the solution, nor that something hidden is needed.
  expect(JSON.stringify(await fileOf(door.id))).not.toMatch(/ferryman|Something|Oren/);
  const step = (await journal.entries.list(gameId)).find(({ id }) => id === todo.id)!.steps[0];
  await journal.hidden.set(gameId, 'entry', step.id, {
    parts: ['text'],
    label: 'Secret step',
  });
  expect(JSON.stringify(await fileOf(todo.id))).not.toMatch(/oil|Secret step/);
  await journal.close();
});

it('shares a character and a place, but not one whose name is hidden', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const personId = await journal.people.add(gameId, {
    ...blankPerson,
    name: 'Mira',
    description: 'Tall',
    status: 'Missing',
    notes: 'Owes me',
  });
  const castle = await journal.places.add(gameId, {
    name: 'Castle',
    notes: null,
    parentId: null,
  });
  const hall = await journal.places.add(gameId, {
    name: 'Hall',
    notes: 'Cold',
    parentId: castle,
  });
  const person = async () => personDocument((await journal.people.list(gameId))[0], 'Tidewatch');
  const place = async () => {
    const places = await journal.places.list(gameId);
    return placeDocument(
      places.find(({ id }) => id === hall)!,
      places,
      'Tidewatch',
    );
  };
  expect(toMarkdownFile((await person())!)).toBe('# Mira\n\nTall\n\n**Status:** Missing\n\nOwes me\n');
  expect(toTextFile((await place())!)).toBe('Hall\n\nCold\n');
  await journal.hidden.set(gameId, 'person', personId, {
    parts: ['status'],
    label: null,
  });
  expect(JSON.stringify(await person())).not.toContain('Missing');
  await journal.hidden.set(gameId, 'person', personId, {
    parts: ['name'],
    label: null,
  });
  await journal.hidden.set(gameId, 'place', castle, {
    parts: ['name'],
    label: null,
  });
  expect(await person()).toBeNull();
  expect(await place()).toBeNull();
  await journal.close();
});

it('keeps the lines and lists of a long note when a whole game is shared', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({
    gameId,
    kind: 'note',
    text: '# Night market\n\n## Prices\n- **Oil**, 4 coins\n> Never pay first',
  });
  const text = await readableCopy(journal, gameId);
  expect(text).toMatch(
    /- Night market \([^)]*\)\n {2}\*\*Prices\*\*\n {2}- \*\*Oil\*\*, 4 coins\n {2}Never pay first\n/,
  );
  expect(bodyOf(toHtml(textDocument(text)))).toContain('<strong>Oil</strong>, 4 coins<br>  Never pay first');
  await journal.close();
});
