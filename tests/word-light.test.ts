import { expectedOf, loudParts, placeWords } from '@/domain/listen/word-light';

/** A sound made of a tone for each number above zero and quiet for each below, in seconds. */
const sounding = (...parts: number[]) =>
  Int16Array.from(
    parts.flatMap((seconds) =>
      Array.from({ length: Math.abs(seconds) * 24_000 }, (_, at) =>
        seconds > 0 ? 9000 * Math.sin(at / 8) : (at % 7) - 3,
      ),
    ),
  );
const word = (seconds: number, isPause = false) => ({ seconds, isPause });

test('hears where the voice is quiet, and leaves the closed lips of a P', () => {
  const parts = loudParts(sounding(-0.2, 0.5, -0.04, 0.3, -0.3, 0.6, -0.2));
  expect(parts).toHaveLength(2);
  expect(parts[0].from).toBeCloseTo(0.2, 1);
  expect(parts[1].from).toBeCloseTo(1.34, 1);
});

test('starts the word after a comma when the voice goes on', () => {
  const times = placeWords(
    [word(0.3), word(0.3, true), word(0.2), word(0.4)],
    sounding(-0.1, 0.8, -0.4, 0.7, -0.1),
  );
  expect(times[0].from).toBeCloseTo(0.1, 1);
  expect(times[1].from).toBeCloseTo(0.5, 1);
  expect(times[2].from).toBeCloseTo(1.3, 1);
  expect(times[3].to).toBeCloseTo(2, 1);
});

test('copes with quiet, with nothing, and with a dash that is not said', () => {
  expect(placeWords([word(0.3)], sounding(-1))).toEqual([{ from: 0, to: 0 }]);
  expect(placeWords([], sounding(1))).toEqual([]);
  const said = expectedOf(3, [
    { phones: ['HH', 'IY1'], word: 0 },
    { mark: ',', word: 1 },
    { phones: ['HH', 'IY1'], word: 2 },
  ]);
  expect(said[1].seconds).toBe(0);
  const times = placeWords(said, sounding(0.3, -0.2, 0.3));
  expect(times.map(({ from }) => from)).toEqual([...times.map(({ from }) => from)].sort((a, b) => a - b));
});
