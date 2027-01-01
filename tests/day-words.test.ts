import { readDay, tryDay } from '@/domain/basics/day-words';

// A Tuesday.
const now = new Date(2026, 11, 29, 9);
const read = (typed: string, options = {}) => tryDay(typed, { now, dayFirst: false, ...options });

it.each([
  ['Today', '2026-12-29'],
  ['yesterday.', '2026-12-28'],
  ['3 days ago', '2026-12-26'],
  ['a week ago', '2026-12-22'],
  ['Monday', '2026-12-28'],
  ['last friday', '2026-12-25'],
  ['tue', '2026-12-22'],
  ['Dec 24', '2026-12-24'],
  ['December 24th, 2025', '2025-12-24'],
  ['the 24th of December 2025', '2025-12-24'],
  ['24 dec. 2025', '2025-12-24'],
  ['Thursday, Dec 24', '2026-12-24'],
  ['on 24 December', '2026-12-24'],
  ['Thu 12/24', '2026-12-24'],
  ['on Friday', '2026-12-25'],
  // Not here yet this year, so it was last year.
  ['Dec 31', '2025-12-31'],
  ['Feb 29', '2024-02-29'],
  ['12/24', '2026-12-24'],
  ['12/24/25', '2025-12-24'],
  ['24.12.2025', '2025-12-24'],
  ['12/24/98', '1998-12-24'],
  ['2025-12-4', '2025-12-04'],
  ['2025/12/24', '2025-12-24'],
])('reads %s', (typed, day) => expect(read(typed)).toBe(day));

it('follows the region where both numbers could be the month', () => {
  expect(read('3/4/2026')).toBe('2026-03-04');
  expect(read('3/4/2026', { dayFirst: true })).toBe('2026-04-03');
  expect(read('12/24/2025', { dayFirst: true })).toBe('2025-12-24');
});

it('takes a month or a year only where that is enough', () => {
  const coarse = { coarse: true };
  expect(read('2011', coarse)).toBe('2011');
  expect(read('2011-8', coarse)).toBe('2011-08');
  expect(read('March 2024', coarse)).toBe('2024-03');
  expect(read('october', coarse)).toBe('2026-10');
  for (const typed of ['2011', '2011-8', 'March 2024', 'october']) expect(read(typed)).toBeNull();
});

it('never guesses at what isn’t a day', () => {
  for (const typed of [
    'Feb 30',
    '13/13/2025',
    'soon',
    'ma',
    '24',
    '1811-12-24',
    '2026-13',
    'dec 24 25',
    '4/31',
  ])
    expect(read(typed, { coarse: true })).toBeNull();
  expect(readDay('  ')).toBeNull();
  expect(() => readDay('soon')).toThrow('Write a day such as yesterday');
});

it('reads back every day it wrote', () => {
  for (let day = new Date(Date.UTC(2023, 11, 1)); day < new Date(Date.UTC(2025, 1, 1));) {
    const written = day.toISOString().slice(0, 10);
    expect(readDay(written, { now, dayFirst: true })).toBe(written);
    day = new Date(day.getTime() + 86_400_000);
  }
});
