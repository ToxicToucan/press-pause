/**
 * Writes what each voice gets for every line of text.txt, with the app's own code for sounds. So
 * Kokoro is tested as it is in Listen, and both kinds of Kokoro say the same thing.
 */
import { Buffer } from "node:buffer";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { letterSounds, unpackNumbers } from "../../src/domain/listen/letter-sounds.ts";
import { readAloud } from "../../src/domain/listen/read-aloud.ts";
import { toVoiceNumbers } from "../../src/domain/listen/voice-sounds.ts";

const here = (path) => new URL(path, import.meta.url);
const voices = "../../assets/voices/";
const words = readFileSync(here(`${voices}words.txt`), "utf8");
const dictionary = {
  find: (word) => {
    const at = words.indexOf(`\n${word} `);
    return at < 0
      ? null
      : words
          .slice(at + word.length + 2, words.indexOf("\n", at + 1))
          .split(" ");
  },
  guess: letterSounds(readFileSync(here(`${voices}letters.bin`))),
};

/** The Core ML version takes 128 numbers at a time, with one at each end. It breaks at a space. */
const most = 126;
const space = 16;
function inPieces(numbers) {
  if (numbers.length <= most) return [numbers];
  const at = numbers.lastIndexOf(space, most);
  if (at <= 0) throw new Error("A word is too long for the Core ML version.");
  return [numbers.slice(0, at), ...inPieces(numbers.slice(at + 1))];
}

const lines = readFileSync(here("text.txt"), "utf8")
  .trim()
  .split("\n")
  .map((text) => {
    const numbers = toVoiceNumbers(readAloud(text, dictionary), "kokoro");
    return { text, numbers, pieces: numbers.flatMap(inPieces) };
  });
mkdirSync(here("Made/"), { recursive: true });
writeFileSync(here("Made/lines.json"), JSON.stringify(lines));
const [style] = unpackNumbers(
  readFileSync(here(`${voices}heart.bin`)),
  [510 * 256],
  Int16Array,
);
writeFileSync(here("Made/heart.f32"), Buffer.from(style.buffer));
console.log(
  `${lines.length} lines, the longest piece has ${Math.max(...lines.flatMap(({ pieces }) => pieces.map((piece) => piece.length)))} numbers.`,
);
