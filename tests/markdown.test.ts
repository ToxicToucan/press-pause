import {
  linksIn,
  readMarkdown,
  renameLinks,
  titleOf,
  toggleTask,
  toWords,
  type Style,
} from '@/domain/writing/markdown';
import {
  applyAction,
  applyEdit,
  editBetween,
  pressEnter,
  finishLink,
  linkBeingTyped,
  looks,
  looksOf,
  startsSentence,
  type EditAction,
} from '@/domain/writing/markdown-edit';

/** Each piece of the only line, with what it looks like. */
const pieces = (text: string) =>
  readMarkdown(text)[0].runs.map(({ from, to, style }) => [text.slice(from, to), style]);
const shown = (text: string): [string, Style][] =>
  pieces(text).filter(([, style]) => !(style as Style).sign) as [string, Style][];

describe('reading Markdown', () => {
  it('leaves old notes as they were written', () => {
    for (const text of [
      'Bronze door handle',
      '5 * 3 * 2 keys',
      'save_file_name and another_one_here',
      '#3 is the red door',
      '-5 HP each turn',
      'Is x > y? **',
      'a [note] (not a link)',
      '4-1-7-2',
      '~5 minutes, ~6 enemies',
      '1.5 hours',
      'x == y',
    ]) {
      expect(toWords(text)).toBe(text);
      expect(shown(text)).toEqual([[text, {}]]);
    }
  });

  it('reads what stands around words', () => {
    expect(shown('a **b** *c* _d_ ~~e~~ ==f== `g*h*`')).toEqual([
      ['a ', {}],
      ['b', { bold: true }],
      [' ', {}],
      ['c', { italic: true }],
      [' ', {}],
      ['d', { italic: true }],
      [' ', {}],
      ['e', { strike: true }],
      [' ', {}],
      ['f', { marked: true }],
      [' ', {}],
      ['g*h*', { code: true }],
    ]);
    expect(shown('***both***')).toEqual([['both', { bold: true, italic: true }]]);
    expect(toWords('**a *b***')).toBe('a b');
    expect(toWords('*a **b** c*')).toBe('a b c');
    expect(toWords('\\*not italic\\*')).toBe('*not italic*');
  });

  it('reads links to notes and to pages', () => {
    expect(shown('Ask [[The ferryman]] or [[The mill#Door|that place]].')).toEqual([
      ['Ask ', {}],
      ['The ferryman', { link: 'The ferryman' }],
      [' or ', {}],
      ['that place', { link: 'The mill' }],
      ['.', {}],
    ]);
    expect(shown('[Guide](https://a.test/b_(c)) and https://a.test/x_y_z.')).toEqual([
      ['Guide', { url: 'https://a.test/b_(c)' }],
      [' and ', {}],
      ['https://a.test/x_y_z', { url: 'https://a.test/x_y_z' }],
      ['.', {}],
    ]);
    expect(linksIn('[[A]] [[a]] `[[B]]` [[C|see]]')).toEqual(['a', 'C']);
  });

  it('reads headings, lists, boxes, quotes, code and lines', () => {
    const text =
      '# Mill\n## Door\n- [ ] Bell\n  - [x] Rope\n* Sack\n2. Two\n> Said\n---\n```\n**raw**\n```\nEnd';
    expect(readMarkdown(text).map(({ kind, level, done }) => [kind, level, done])).toEqual([
      ['heading', 1, false],
      ['heading', 2, false],
      ['task', 0, false],
      ['task', 1, true],
      ['bullet', 0, false],
      ['number', 0, false],
      ['quote', 0, false],
      ['rule', 0, false],
      ['fence', 0, false],
      ['code', 0, false],
      ['fence', 0, false],
      ['text', 0, false],
    ]);
    expect(toWords(text)).toBe('Mill\nDoor\nBell\n☑ Rope\nSack\n2. Two\nSaid\n\n\n**raw**\n\nEnd');
    expect(titleOf('\n\n## **The** mill\nmore')).toBe('The mill');
  });

  it('keeps every letter in its lines', () => {
    const signs = [
      '*',
      '**',
      '_',
      '~~',
      '==',
      '`',
      '[[',
      ']]',
      '|',
      '\\',
      ' ',
      'a',
      'b',
      '\n',
      '- [ ] ',
      '# ',
      '> ',
      '```',
      'https://a.test',
    ];
    let seed = 7;
    const next = (count: number) => (seed = (seed * 48271) % 2147483647) % count;
    for (let turn = 0; turn < 3000; turn++) {
      const text = Array.from({ length: next(16) }, () => signs[next(signs.length)]).join('');
      let at = 0;
      for (const line of readMarkdown(text)) {
        expect(line.from).toBe(at);
        for (const run of line.runs) {
          expect(run.from).toBe(at);
          expect(run.to).toBeGreaterThan(run.from);
          at = run.to;
        }
        expect(at).toBe(line.to);
        at++;
      }
    }
  });

  it('stays quick with signs that never close', () => {
    const start = Date.now();
    readMarkdown('*a '.repeat(20_000));
    readMarkdown('`'.repeat(3) + 'a `` b '.repeat(5_000));
    readMarkdown('[['.repeat(20_000));
    expect(Date.now() - start).toBeLessThan(1500);
  });

  it('follows a new name and ticks a box', () => {
    expect(
      renameLinks('[[the  Mill]] [[The mill|there]] [[The mill#Door]] [[Mill]]', 'The mill', 'Old mill'),
    ).toBe('[[Old mill]] [[Old mill|there]] [[Old mill#Door]] [[Mill]]');
    expect(renameLinks('[[A]]', 'A', 'B|C')).toBe('[[A]]');
    expect(toggleTask('x\n- [ ] Bell\ny', 2)).toBe('x\n- [x] Bell\ny');
    expect(toggleTask('- [x] Bell', 0)).toBe('- [ ] Bell');
  });
});

describe('typing Markdown', () => {
  /** `|` is the cursor, or two of them are a selection. */
  const act = (marked: string, action: EditAction) => {
    const start = marked.indexOf('|');
    const end = Math.max(start, marked.lastIndexOf('|') - 1);
    const text = marked.replaceAll('|', '');
    const edit = applyAction(text, { start, end }, action);
    const after = applyEdit(text, edit);
    const { selection } = edit;
    return selection.start === selection.end
      ? `${after.slice(0, selection.start)}|${after.slice(selection.start)}`
      : `${after.slice(0, selection.start)}|${after.slice(selection.start, selection.end)}|${after.slice(selection.end)}`;
  };

  it('has buttons that also undo what they did', () => {
    expect(act('The mi|ll', 'heading')).toBe('# The mi|ll');
    expect(act('# The mi|ll', 'heading')).toBe('## The mi|ll');
    expect(act('## The mi|ll', 'heading')).toBe('The mi|ll');
    expect(act('a |b c| d', 'bold')).toBe('a **|b c|** d');
    expect(act('a **|b c|** d', 'bold')).toBe('a |b c| d');
    expect(act('a| b |c', 'bold')).toBe('a **|b|** c');
    expect(act('a |', 'bold')).toBe('a **|**');
    // Again after typing goes on behind the words.
    expect(act('a **b|** c', 'bold')).toBe('a **b**| c');
    expect(act('[[b|]]', 'link')).toBe('[[b]]|');
    expect(act('**a** |**b**', 'bold')).not.toBe('**a** **|b**');
    expect(act('x\nBell|', 'task')).toBe('x\n- [ ] Bell|');
    expect(act('- [x] Bell|', 'task')).toBe('Bell|');
    expect(act('- [ ] Bell|', 'bullet')).toBe('- Bell|');
    expect(act('- Bell|', 'task')).toBe('- [ ] Bell|');
    expect(act('|a\n\nb|', 'bullet')).toBe('|- a\n\n- b|');
    expect(act('|', 'link')).toBe('[[|]]');
  });

  it('goes on with a list on Enter, and ends it on an empty line', () => {
    const enter = (marked: string) => {
      const at = marked.includes('|') ? marked.indexOf('|') : marked.length;
      const text = marked.replace('|', '');
      const edit = pressEnter(text, at);
      return edit && applyEdit(text, edit);
    };
    expect(enter('- a')).toBe('- a\n- ');
    expect(enter('  - [x] a')).toBe('  - [x] a\n  - [ ] ');
    expect(enter('9. a')).toBe('9. a\n10. ');
    expect(enter('- a\n- ')).toBe('- a\n');
    expect(enter('a')).toBeNull();
    // A pair that was opened with a button stays whole.
    expect(enter('a **b|**\nc')).toBe('a **b**\n\nc');
    expect(enter('- [ ] Ask [[Mara|]]')).toBe('- [ ] Ask [[Mara]]\n- [ ] ');
    expect(enter('a |** b')).toBeNull();
    expect(enter('a|**')).toBeNull();
  });

  it('knows which link is being typed', () => {
    const text = 'Ask [[fer';
    const link = linkBeingTyped(text, { start: 9, end: 9 })!;
    expect(link.typed).toBe('fer');
    expect(applyEdit(text, finishLink(link, 'The ferryman'))).toBe('Ask [[The ferryman]]');
    const closed = linkBeingTyped('[[fer]] x', { start: 4, end: 4 })!;
    expect(applyEdit('[[fer]] x', finishLink(closed, 'Ferry'))).toBe('[[Ferry]] x');
    expect(linkBeingTyped('[[fer]] x', { start: 9, end: 9 })).toBeNull();
    expect(editBetween('the cat sat', 'the big cat sat')).toMatchObject({
      from: 4,
      to: 4,
      text: 'big ',
    });
  });

  it('shows signs only on the line with the cursor', () => {
    const text = '- [ ] a\n**b**';
    const has = (at: number | null) => {
      const all = looksOf(text, at === null ? null : { start: at, end: at });
      return Array.from({ length: all.length / 4 }, (_, index) => all[index * 4 + 2]);
    };
    expect(has(null)).toEqual([looks.list, looks.box, looks.hidden, looks.bold, looks.hidden]);
    expect(has(3)).toEqual([looks.list, looks.faded, looks.hidden, looks.bold, looks.hidden]);
    expect(has(9)).toEqual([looks.list, looks.box, looks.faded, looks.bold, looks.faded]);
  });

  it('keeps words bold when a space is typed behind them', () => {
    const bold = (text: string, at: number) => {
      const all = looksOf(text, { start: at, end: at });
      const found = all.findIndex((look, index) => index % 4 === 2 && look === looks.bold);
      return found < 0 ? null : text.slice(all[found - 2], all[found - 1]);
    };
    // As typed, with the cursor right before the closing signs.
    for (const words of ['only', 'only ', 'only a', 'only at ', 'only at night']) {
      expect(bold(`Go **${words}**`, 5 + words.length)).toBe(words);
      expect(bold(`- [ ] **${words}**`, 8 + words.length)).toBe(words);
    }
    // Anywhere else it looks the way the note will.
    expect(bold('Go **only **', 12)).toBeNull();
    expect(bold('Go **only **', 5)).toBeNull();
    const task = '- [ ] **';
    expect(looksOf(task, { start: 6, end: 6 })).toEqual(looksOf(task, { start: 7, end: 7 }));
    expect(looksOf('* **', { start: 2, end: 2 })).toEqual(looksOf('* **', { start: 3, end: 3 }));
  });

  test('knows when the keyboard starts with a capital', () => {
    for (const words of ['', 'Old mill\n', 'Open at night. ', 'Who has it? ', 'It is shut!\n\n']) {
      expect(startsSentence(words)).toBe(true);
    }
    for (const words of ['Old mill', 'Old mill ', 'Go to 3.5', 'It is shut.']) {
      expect(startsSentence(words)).toBe(false);
    }
  });
});
