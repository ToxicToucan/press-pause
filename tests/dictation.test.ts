import {
  hear,
  namesToHear,
  nothingHeard,
  pickLanguage,
  placeWords,
  wordsOf,
} from '@/domain/writing/dictation';
import { fileAs, isMemoKind, memoKindIds, memoKindsFor, memoLink } from '@/domain/writing/memo';

const atEnd = (text: string) => ({ start: text.length, end: text.length });

it('joins finished pieces and lets the last one change', () => {
  let heard = hear(nothingHeard, 'The door', false);
  heard = hear(heard, 'The door is locked.', true);
  heard = hear(heard, ' Need a', false);
  expect(wordsOf(heard)).toBe('The door is locked. Need a');
  heard = hear(heard, ' Need a key.', true);
  // iPhones send an empty last piece.
  heard = hear(heard, '', true);
  expect(wordsOf(heard)).toBe('The door is locked. Need a key.');
});

it('puts words at the cursor with the spaces they need', () => {
  expect(placeWords('', atEnd(''), ' Hello there. ', false)).toBe('Hello there.');
  expect(placeWords('One.', atEnd('One.'), 'Two.', false)).toBe('One. Two.');
  expect(placeWords('One.\n', atEnd('One.\n'), 'Two.', false)).toBe('One.\nTwo.');
  expect(placeWords('the gate', { start: 4, end: 4 }, 'old', false)).toBe('the old gate');
  expect(placeWords('the old gate', { start: 4, end: 7 }, 'new', false)).toBe('the new gate');
  expect(placeWords('Ask, then go', { start: 3, end: 3 }, 'Nyx', false)).toBe('Ask Nyx, then go');
  // Hearing nothing never deletes what was selected.
  expect(placeWords('the old gate', { start: 4, end: 7 }, ' ', false)).toBe('the old gate');
});

it('leaves the full stop off a name', () => {
  expect(placeWords('', atEnd(''), 'Nyx.', true)).toBe('Nyx');
  expect(placeWords('', atEnd(''), 'Who is it?', true)).toBe('Who is it?');
  expect(placeWords('', atEnd(''), 'And then...', true)).toBe('And then...');
});

it('listens for names, not for sentences', () => {
  expect(namesToHear(['Nyx', 'Castle > East Hall', 'Nyx', 'A note that goes on for a while', ' '])).toEqual([
    'Nyx',
    'Castle',
    'East Hall',
  ]);
  expect(namesToHear(Array.from({ length: 300 }, (_, index) => `Name ${index}`))).toHaveLength(100);
});

it('finds the closest language the phone can type up', () => {
  const offered = ['de-DE', 'en-AU', 'en-US', 'nl-NL'];
  expect(pickLanguage('en-AU', offered)).toBe('en-AU');
  expect(pickLanguage('en-NL', offered)).toBe('en-US');
  expect(pickLanguage('de-AT', offered)).toBe('de-DE');
  expect(pickLanguage('xx', offered)).toBe('en-US');
});

it('files every kind where its tab looks for it', () => {
  const own = [{ id: 'tab-1', name: 'Recipes', emoji: '🍳' }];
  expect(fileAs('note', own)).toEqual({ kind: 'note', discoveryType: null, tabId: null });
  expect(fileAs('todo', own)).toEqual({ kind: 'todo', discoveryType: null, tabId: null });
  expect(fileAs('misc', own)).toEqual({ kind: 'note', discoveryType: null, tabId: null });
  expect(fileAs('mystery', own)).toEqual({ kind: 'discovery', discoveryType: 'mystery', tabId: null });
  expect(fileAs('tab-1', own)).toEqual({ kind: 'note', discoveryType: null, tabId: 'tab-1' });
  expect(memoKindsFor(['journal', 'code'])).toEqual(['note', 'todo', 'code']);
  expect(isMemoKind('toString')).toBe(false);
});

it('keeps the links that are already in shortcuts working', () => {
  expect(memoLink('gamejournal', {})).toBe('gamejournal://memo');
  expect(memoLink('gamejournal', { kind: 'mystery' })).toBe('gamejournal://memo?kind=mystery');
  expect(memoLink('gamejournal', { game: 'a b', kind: 'todo' })).toBe(
    'gamejournal://memo?game=a%20b&kind=todo',
  );
  expect(memoKindIds).toEqual([
    'note',
    'todo',
    'misc',
    'mystery',
    'item',
    'place',
    'person',
    'puzzle',
    'code',
    'power',
  ]);
});
