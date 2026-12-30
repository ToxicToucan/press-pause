/** The small print at the bottom of a box: always there, and always the same for a game. */

import { smallPrintOf } from '@/domain/shelves/small-print';

test('is the same for the same game', () => {
  expect(smallPrintOf('Lantern Hollow', 'NS2')).toEqual(smallPrintOf('Lantern Hollow', 'NS2'));
});

test('is whole for a game nothing is known about', () => {
  const { rating, code, warning } = smallPrintOf('', null);
  expect(rating.length).toBeGreaterThan(3);
  // Longer ones were cut off on an iPhone.
  expect(rating.length).toBeLessThanOrEqual(13);
  expect(code).toMatch(/^PP-\d{5}$/);
  expect(warning).toHaveLength(2);
});

test('has the system in its number, short and without spaces', () => {
  expect(smallPrintOf('Lantern Hollow', 'Game Boy')).toMatchObject({
    code: expect.stringMatching(/^PP-GAMEB-\d{5}$/),
  });
});
