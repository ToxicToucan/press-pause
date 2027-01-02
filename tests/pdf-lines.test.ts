import { looksLikePdf, titleOfAddress } from '@/domain/files/pdf';
import {
  areaAt,
  guessOrder,
  isPlain,
  mendRows,
  pageOf,
  readingOf,
  splitRows,
  type Page,
  type Row,
} from '@/domain/files/pdf-columns';
import { lineAt, linesOfPage, PageLiner, rowsUnder, sentencesOf, wordsIn } from '@/domain/files/pdf-lines';

const letter = 6;
const row = (text: string, x: number, y: number, h = 10): Row => {
  let at = x;
  const words = text.split(' ').map((word) => {
    const box = { text: word, x: at, y, w: word.length * letter, h };
    at += box.w + letter;
    return box;
  });
  return { x, y, w: at - letter - x, h, words };
};
const page = (rows: Row[]): Page => ({ width: 600, height: 800, rows });
const textOf = (all: { text: string }[]) => all.map(({ text }) => text);

const left = [
  'Orla has wound the clockwork every',
  'evening for many long years now and',
  'she counts the turns while she does',
];
const rightSide = [
  'it out loud, because of one bad night.',
  'Ships do not need her any more today.',
  'They have a new beacon on the bay.',
];
const twoColumns = () =>
  page([
    row('The last lamp on Gull Point', 50, 40, 24),
    ...splitRows(
      left.map((text, number) => {
        const [a, b] = [row(text, 50, 100 + number * 14), row(rightSide[number], 330, 100 + number * 14)];
        return { x: 50, y: a.y, w: 520, h: 10, words: [...a.words, ...b.words] };
      }),
    ),
    row('12', 540, 770),
  ]);

it('reads two columns one after the other, also when a row runs across both', () => {
  const one = twoColumns();
  const reading = readingOf(one);
  expect(reading.areas).toHaveLength(3);
  expect(isPlain(reading)).toBe(false);
  const lines = linesOfPage(one, reading, 4);
  // The sentence goes on in the second column, and the page number is skipped.
  expect(textOf(lines)).toEqual([
    'The last lamp on Gull Point',
    'Orla has wound the clockwork every evening for many long years now and she counts the turns while she does it out loud, because of one bad night.',
    'Ships do not need her any more today.',
    'They have a new beacon on the bay.',
  ]);
  const words = lines[1].text.split(' ');
  expect(lines[1].spots).toHaveLength(words.length);
  const loud = lines[1].spots[words.indexOf('loud,')];
  expect(loud).toMatchObject({ page: 4, y: 100 });
  expect(loud.x).toBeGreaterThan(330);
  expect(lineAt(lines, 4, loud.x + 2, loud.y + 2)).toBe(1);
  expect(lineAt(lines, 4, 300, 700)).toBe(-1);
  expect(lineAt(lines, 3, loud.x + 2, loud.y + 2)).toBe(-1);
  // Three rows on the left and one on the right.
  expect(rowsUnder(lines[1].spots)).toHaveLength(4);
});

it('reads the columns in the order the player gave them, and skips the rest', () => {
  const one = twoColumns();
  const { areas } = readingOf(one);
  const at = (x: number) => areaAt(areas, x, 110);
  expect([at(60), at(340), areaAt(areas, 60, 700)]).toEqual([expect.any(Number), expect.any(Number), -1]);
  const lines = linesOfPage(one, { areas, order: [at(340), at(60)] }, 1);
  expect(lines[0].text).toBe('it out loud, because of one bad night.');
  expect(textOf(linesOfPage(one, { areas, order: [at(340)] }, 1)).join(' ')).not.toContain('Orla');
  // The page number isn't read.
  expect(guessOrder(areas, one)).toHaveLength(2);
});

it('reads a sentence that goes on overleaf as one, and never changes a line it gave', () => {
  const pages = [
    ['It was late when the boat came in and', 'nobody on the wall had seen it until the'],
    ['bell rang twice.', 'Then they all ran.'],
  ].map((texts) => page(texts.map((text, n) => row(text, 60, 80 + n * 14))));
  expect(pages.map(readingOf).every(isPlain)).toBe(true);
  const liner = new PageLiner();
  liner.add(pages[0], readingOf(pages[0]), 1, false);
  expect(liner.lines).toEqual([]);
  liner.add(pages[1], readingOf(pages[1]), 2, true);
  expect(liner.lines[0].text).toBe(
    'It was late when the boat came in and nobody on the wall had seen it until the bell rang twice.',
  );
  expect(new Set(liner.lines[0].spots.map((spot) => spot.page))).toEqual(new Set([1, 2]));
});

it('goes past a page without words, and gives the end of the last page', () => {
  const liner = new PageLiner();
  const open = page([row('The last words without a dot', 60, 80)]);
  liner.add(open, readingOf(open), 1, false);
  const empty = page([]);
  liner.add(empty, readingOf(empty), 2, true);
  expect(textOf(liner.lines)).toEqual(['The last words without a dot']);
});

it('makes a word whole that was cut at the end of a row', () => {
  const one = page([
    row('She keeps the letters in the cup-', 60, 80),
    row('board where they stay dry.', 60, 94),
  ]);
  const [line] = linesOfPage(one, readingOf(one), 1);
  expect(line.text).toContain('in the cupboard where');
  expect(line.spots[line.text.split(' ').indexOf('where')].y).toBe(94);
  expect(line.spots).toHaveLength(line.text.split(' ').length);
});

it('mends rows that came in parts, also ones cut inside a word, and leaves columns apart', () => {
  const rows = [
    ...left.map((text, number) => row(text, 50, 100 + number * 14)),
    ...rightSide.map((text, number) => row(text, 330, 100 + number * 14)),
  ];
  const cut = rows.flatMap((one, number) => {
    const { words, y, h } = one;
    if (number % 2) return [one];
    const part = (some: Row['words']): Row => ({
      x: some[0].x,
      y,
      h,
      w: some.at(-1)!.x + some.at(-1)!.w - some[0].x,
      words: some,
    });
    const { text, x, w } = words[3];
    const start = { ...words[3], text: text.slice(0, 1), w: letter };
    const end = { ...words[3], text: text.slice(1), x: x + letter, w: w - letter };
    return [part([end, ...words.slice(4)]), part([...words.slice(0, 3), start])];
  });
  const said = (all: Row[]) => all.map(({ words }) => textOf(words).join(' ')).sort();
  expect(said(mendRows(cut))).toEqual(said(rows));
  expect(readingOf(page(mendRows(cut))).areas).toHaveLength(2);
});

it('takes the words inside a box that was drawn', () => {
  const one = pageOf(600, 800, [
    row('Press A to jump and B to run.', 60, 80).words,
    row('Hold both to climb.', 60, 200).words,
  ]);
  const lines = linesOfPage(one, readingOf(one), 1);
  expect(wordsIn(lines, { x: 0, y: 70, w: 600, h: 40 })).toBe('Press A to jump and B to run.');
  expect(wordsIn(lines, { x: 55, y: 190, w: 70, h: 30 })).toBe('Hold both');
  expect(wordsIn(lines, { x: 0, y: 70, w: 600, h: 150 })).toBe(
    'Press A to jump and B to run.\n\nHold both to climb.',
  );
  expect(wordsIn(lines, { x: 300, y: 400, w: 100, h: 100 })).toBe('');
});

it('knows where a sentence ends', () => {
  expect(sentencesOf('Mr. Fern waits. He has 3.5 keys, e.g. a red one! Take it.')).toEqual([
    'Mr. Fern waits.',
    'He has 3.5 keys, e.g. a red one!',
    'Take it.',
  ]);
  expect(sentencesOf(`${'word '.repeat(200)}end.`).every(({ length }) => length <= 320)).toBe(true);
});

it('tells a link to a PDF by its end, and names it', () => {
  expect(looksLikePdf('https://manuals.example/a/Lantern_Hollow.PDF?from=list')).toBe(true);
  for (const other of [
    'https://manuals.example/pdf',
    'https://x.example/a.pdf.html',
    'a.pdf',
    'pdf:12',
    '',
  ]) {
    expect(looksLikePdf(other)).toBe(false);
  }
  expect(titleOfAddress('https://manuals.example/a/Lantern_Hollow%20(EU).pdf')).toBe('Lantern Hollow (EU)');
  expect(titleOfAddress('https://manuals.example/50%.pdf')).toBe('50%');
});
