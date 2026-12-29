import { keyWidth, leastKey } from '@/domain/basics/key-width';

it('always cuts a key in sight when there are more than fit', () => {
  for (let room = 150; room < 370; room += 1) {
    const width = keyWidth(room, 8, 12);
    const cut = (room / width) % 1;
    expect(width).toBeGreaterThanOrEqual(leastKey);
    expect(cut).toBeGreaterThan(0.29);
    expect(cut).toBeLessThan(0.71);
  }
});

it('shares the room when all of them fit', () => {
  expect(keyWidth(412, 8, 12)).toBe(50);
  expect(keyWidth(0, 8)).toBe(leastKey);
});
