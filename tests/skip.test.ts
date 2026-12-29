import { jump, letterSeconds, usualLetterSeconds, wordStart } from '@/domain/listen/skip';
import { cutWav, toWav } from '@/domain/basics/wav';

const lines = [2, 8, 1, 1, 10];
const go = (index: number, seconds: number, by: number) =>
  jump({ index, seconds }, by, (at) => lines[at], lines.length);

it('jumps by seconds, also over several short lines', () => {
  expect(go(1, 6, -5)).toEqual({ index: 1, seconds: 1 });
  expect(go(1, 1, 5)).toEqual({ index: 1, seconds: 6 });
  expect(go(1, 1, -2)).toEqual({ index: 0, seconds: 1 });
  expect(go(1, 6, 5)).toEqual({ index: 4, seconds: 1 });
  expect(go(4, 1, -5)).toEqual({ index: 1, seconds: 6 });
  expect(go(0, 1, -5)).toEqual({ index: 0, seconds: 0 });
  expect(go(4, 6, 5)).toBeNull();
});

it('starts at a word, and never after the last one', () => {
  const text = 'The king is “ill”. —';
  expect(wordStart(text, 0)).toBe(0);
  expect(text.slice(wordStart(text, 6))).toBe('king is “ill”. —');
  expect(text.slice(wordStart(text, 19))).toBe('“ill”. —');
  // No spaces to go by.
  expect(wordStart('森'.repeat(200), 75)).toBe(75);
});

it('learns how fast a voice talks, at any speed, and not from a word or two', () => {
  const from = { letter: 0, time: 0 };
  expect(letterSeconds(usualLetterSeconds, from, { letter: 40, time: 2000 }, 1)).toBeCloseTo(0.05);
  expect(letterSeconds(usualLetterSeconds, from, { letter: 40, time: 2000 }, 1.5)).toBeCloseTo(0.075);
  expect(letterSeconds(usualLetterSeconds, from, { letter: 8, time: 500 }, 1)).toBe(usualLetterSeconds);
});

it('cuts the start off a sound, and leaves a moment of it', () => {
  const wav = toWav([Float32Array.from({ length: 1000 }, (_, at) => at / 1000)], 100);
  const cut = cutWav(wav, 4);
  const read = new DataView(cut.buffer);
  expect(cut.length).toBe(44 + 600 * 2);
  expect(read.getUint32(4, true)).toBe(cut.length - 8);
  expect(read.getUint32(40, true)).toBe(1200);
  expect(read.getInt16(44, true)).toBe(new DataView(wav.buffer).getInt16(44 + 400 * 2, true));
  expect(cutWav(wav, 0)).toBe(wav);
  expect(cutWav(wav, 99).length).toBe(44 + 10 * 2);
});
