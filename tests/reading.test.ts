import { blankEntry, type Entry } from '@/domain/journal/entry';
import { readEntry, readPerson, readSession, readTexts, toLines } from '@/domain/writing/reading';
import { blankPerson, type Person } from '@/domain/world/person';
import type { Session } from '@/domain/sessions/session';

const shown = (text: string) => toLines('t', text).map((line) => line.shown);
const entry = (details: Partial<Entry>) =>
  ({ ...blankEntry, id: 'e', kind: 'note', text: '', doneAt: null, hidden: [], ...details }) as Entry;
const said = ({ statements }: { statements: { text: string }[] }) => statements.map(({ text }) => text);

it('cuts a text into sentences and loses no letter of it', () => {
  const story =
    'KING OF THE HILL\n\nSTORY\nDeep in the forest stands a tower. "Who built it?" asked Dr. Vale. Nobody knows...\n' +
    '***\n1. Find the key 3.5 miles out.\n\n古い塔。鍵を探す。 See https://example.com/a.b now';
  expect(shown(story)).toEqual([
    'KING OF THE HILL\n\n',
    'STORY\n',
    'Deep in the forest stands a tower. ',
    '"Who built it?" ',
    'asked Dr. Vale. ',
    'Nobody knows...\n***\n',
    '1. Find the key 3.5 miles out.\n\n',
    '古い塔。',
    '鍵を探す。 ',
    'See https://example.com/a.b now',
  ]);
  for (const text of [story, 'x', '...', '\n\nA', 'No end', 'a.b.c. d', '- one\n- two', '🙂\n🙂 ok']) {
    expect(shown(text).join('')).toBe(text);
  }
  expect(toLines('t', story).at(-1)!.text).toBe('See a link now.');
});

it('stays quick with the longest text there can be', () => {
  const start = Date.now();
  for (const text of ['word '.repeat(4000), '.'.repeat(20_000), '\n'.repeat(20_000), 'A. '.repeat(6000)]) {
    expect(shown(text).join('')).toBe(text);
  }
  expect(Date.now() - start).toBeLessThan(2000);
});

it('says each part by name, calls a theory one, and leaves out what is empty', () => {
  const rope = entry({ id: 'rope', kind: 'discovery', text: 'Rope' });
  const well = entry({
    kind: 'discovery',
    text: 'Dry well',
    details: 'Smells of salt',
    discoveryIds: ['rope'],
    clues: [
      { kind: 'fact', text: 'It is deep' },
      { kind: 'theory', text: 'It leads to the sea' },
    ],
  });
  expect(said(readEntry(well, [well, rope]))).toEqual([
    'Dry well.',
    'More about it.',
    'Smells of salt.',
    'What it needs.',
    'Rope.',
    'Fact.',
    'It is deep.',
    'Theory.',
    'It leads to the sea.',
  ]);
  const steps = [
    { id: 'a', text: 'Red gem', optional: false, doneAt: '2026-01-01' },
    { id: 'b', text: 'Blue gem', optional: false, doneAt: null },
  ];
  expect(said(readEntry(entry({ kind: 'todo', text: 'Open the tower', steps }), []))).toEqual([
    'Open the tower.',
    'Steps.',
    'Red gem, done.',
    'Blue gem.',
  ]);
  const session = { place: 'Mill', notes: 'Met Oren. He lied.' } as Session;
  expect(said(readSession(session, []))).toEqual([
    'What you did.',
    'Met Oren.',
    'He lied.',
    'Where you stopped.',
    'Mill.',
  ]);
  expect(readTexts([['text', null, ' ']])).toEqual({ passages: [], statements: [] });
});

it('starts a character with the name, and says nothing about one with only a name', () => {
  const mira = { ...blankPerson, id: 'm', name: 'Mira' } as unknown as Person;
  expect(said(readPerson(mira))).toEqual([]);
  expect(said(readPerson({ ...mira, status: 'Missing', notes: 'Owes me a lamp' }))).toEqual([
    'Mira.',
    'Status: Missing.',
    'Owes me a lamp.',
  ]);
});
