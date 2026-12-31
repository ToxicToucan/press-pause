import { onceFor } from '@/domain/basics/once';

it('works something out once for each key', () => {
  const memory = new Map<string, number>();
  let count = 0;
  const lengthOf = (word: string) =>
    onceFor(memory, word, () => {
      count++;
      return word.length;
    });
  expect([lengthOf('key'), lengthOf(''), lengthOf('key'), lengthOf('')]).toEqual([3, 0, 3, 0]);
  expect(count).toBe(2);
});
