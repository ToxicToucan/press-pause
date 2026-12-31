/** What a voice gets in place of a line, and which word of the line each spoken word comes from. */

import { sayWords } from './spoken';
import { spokenParts, type SayAs } from './voice';

/**
 * `from` has a number for each word of `text`: which word of the line it stands for. The page lights up that
 * one, so "$3.50" stays lit while "3 dollars and 50 cents" is said.
 */
export type Speech = { text: string; from: number[] };

const spaces = /\s/;
export const wordsOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/** Which word of a text the letter at `place` is in. A space counts for the word before it. */
export function wordAt(text: string, place: number): number {
  let word = -1;
  for (let at = 0; at <= Math.min(place, text.length - 1); at++) {
    if (!spaces.test(text[at]) && (at === 0 || spaces.test(text[at - 1]))) word += 1;
  }
  return Math.max(0, word);
}

/** Where a word begins, as a letter of the text. */
export const letterOf = (text: string, word: number): number =>
  [...text.matchAll(/\S+/g)][word]?.index ?? text.length;

/**
 * Names the way the player wants them said, then money, dates and short forms as words. `isEnglish` is
 * false for a voice of another language, which would read English words strangely.
 */
export function speechOf(line: string, sayAs: SayAs[], isEnglish = true): Speech {
  // Every word that is going to be said, with the word of the line it begins in.
  const words: { text: string; from: number }[] = [];
  let [from, isInWord, isNew] = [-1, false, true];
  for (const { text, instead } of spokenParts(line, sayAs)) {
    if (instead !== undefined) {
      // A name with its own way to be said. It can be more words than the name, or fewer.
      const starts = isInWord ? from : from + 1;
      instead.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (spaces.test(part)) isNew = true;
        else if (isNew || words.length === 0) {
          words.push({ text: part, from: starts });
          isNew = false;
        } else words[words.length - 1].text += part;
      });
      from = starts + wordsOf(text).length - 1;
      isInWord = true;
      continue;
    }
    for (const letter of text) {
      if (spaces.test(letter)) {
        [isInWord, isNew] = [false, true];
        continue;
      }
      if (!isInWord) from += 1;
      if (isNew || words.length === 0) words.push({ text: letter, from });
      else words[words.length - 1].text += letter;
      [isInWord, isNew] = [true, false];
    }
  }
  const said = isEnglish ? sayWords(words.map(({ text }) => text)) : words.map(({ text }) => text);
  // One written word can become several, and each of them still belongs to it.
  const spoken = said.flatMap((text, at) => wordsOf(text).map((word) => ({ word, from: words[at].from })));
  return { text: spoken.map(({ word }) => word).join(' '), from: spoken.map((one) => one.from) };
}
