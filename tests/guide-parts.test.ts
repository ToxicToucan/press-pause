/** What the app makes of a guide's page. */

import {
  describeMade,
  inSteps,
  makeOf,
  mostLines,
  noChoice,
  partsOf,
  toPageLines,
  type PageLine,
} from '@/domain/journal/guide-parts';

const page: PageLine[] = [
  { as: 'words', text: 'Welcome.' },
  { as: 'head', text: 'The  mine' },
  { as: 'words', text: 'Go down.' },
  { as: 'step', text: 'Take the key' },
  { as: 'step', text: 'Open the door' },
  { as: 'head', text: 'Empty' },
  { as: 'head', text: 'Tower' },
  { as: 'step', text: 'Climb' },
];

it('splits a page at its headings and leaves out empty ones', () => {
  expect(partsOf(page, 'Puzzles')).toEqual([
    { title: 'Puzzles', lines: [{ text: 'Welcome.', isStep: false }] },
    {
      title: 'The mine',
      lines: [
        { text: 'Go down.', isStep: false },
        { text: 'Take the key', isStep: true },
        { text: 'Open the door', isStep: true },
      ],
    },
    { title: 'Tower', lines: [{ text: 'Climb', isStep: true }] },
  ]);
});

it('finds the headings, lists and paragraphs of a plain text', () => {
  const text = [
    '==================\n|  1. THE MINE   |\n==================',
    'Go down and\ntake the lamp.',
    '- Take the key\n- Open the door\n  with it',
    'TOWER',
    'Climb up. NOW.',
    '-----',
  ].join('\n\n');
  expect(partsOf([{ as: 'plain', text }], 'Old guide')).toEqual([
    {
      title: '1. THE MINE',
      lines: [
        { text: 'Go down and take the lamp.', isStep: false },
        { text: 'Take the key', isStep: true },
        { text: 'Open the door with it', isStep: true },
      ],
    },
    { title: 'TOWER', lines: [{ text: 'Climb up. NOW.', isStep: false }] },
  ]);
});

it('makes notes and to-dos of what was picked, and nothing else', () => {
  const parts = partsOf(page, 'Puzzles');
  expect(makeOf(parts, {}, 'From x')).toEqual([]);
  const made = makeOf(
    parts,
    { 0: noChoice, 1: { use: 'note', off: [] }, 2: { use: 'steps', off: [0] } },
    'From x',
  );
  expect(made).toEqual([
    { kind: 'note', text: 'The mine\n\nGo down.\n\n- Take the key\n- Open the door\n\nFrom x', steps: [] },
  ]);
  const todos = makeOf(parts, { 1: { use: 'each', off: [0] }, 2: { use: 'steps', off: [] } }, '');
  expect(todos).toEqual([
    { kind: 'todo', text: 'Take the key', steps: [] },
    { kind: 'todo', text: 'Open the door', steps: [] },
    { kind: 'todo', text: 'Tower', steps: ['Climb'] },
  ]);
  expect(describeMade([...made, ...todos])).toBe('1 note and 3 to-dos');
  expect(describeMade([])).toBeNull();
});

it('cuts what is too long for a step or a checklist', () => {
  const long = 'Go left at the well. '.repeat(60).trim();
  const steps = inSteps(long);
  expect(steps.every((step) => step.length <= 500 && step.endsWith('.'))).toBe(true);
  expect(steps.join(' ')).toBe(long);
  expect(inSteps('x'.repeat(1200)).map((step) => step.length)).toEqual([500, 500, 200]);
  const many = partsOf(
    Array.from({ length: 130 }, (_, at) => ({ as: 'step' as const, text: `Shell ${at}` })),
    'Shells',
  );
  expect(
    makeOf(many, { 0: { use: 'steps', off: [] } }, '').map(({ text, steps: all }) => [text, all.length]),
  ).toEqual([
    ['Shells, 1 of 3', 60],
    ['Shells, 2 of 3', 60],
    ['Shells, 3 of 3', 10],
  ]);
});

it('takes only lines from a page that says anything it likes', () => {
  expect(toPageLines('hello')).toBeNull();
  expect(
    toPageLines([null, 3, { as: 'head' }, { as: 'evil', text: 'x' }, { as: 'step', text: ' ' }]),
  ).toEqual([]);
  expect(toPageLines([{ as: 'step', text: 'Climb', more: 1 }])).toEqual([{ as: 'step', text: 'Climb' }]);
  expect(toPageLines(Array(mostLines + 5).fill({ as: 'step', text: 'a' }))).toHaveLength(mostLines);
});
