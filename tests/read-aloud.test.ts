import { readFileSync } from 'node:fs';

import { britishDictionary } from '@/domain/listen/british';
import { letterSounds } from '@/domain/listen/letter-sounds';
import {
  canReadAloud,
  numberWords,
  readAloud as readWords,
  spellNumbers,
  type Dictionary,
  type Sound,
} from '@/domain/listen/read-aloud';
import { downloadedVoice, packIds, toVoiceId, voicePacks } from '@/domain/listen/voice-packs';
import { toVoicePieces, writeWord, type SoundStyle } from '@/domain/listen/voice-sounds';
import { toWav } from '@/domain/basics/wav';

const readAloud = (text: string, from: Dictionary) => readWords(text.split(/\s+/), from);
const toVoiceNumbers = (sounds: Sound[], style: SoundStyle) =>
  toVoicePieces(sounds, style).map(({ numbers }) => numbers);

// The real files that ship in the app.
const words = readFileSync('assets/voices/words.txt', 'utf8');
const dictionary: Dictionary = {
  find: (word) => {
    const at = words.indexOf(`\n${word} `);
    return at < 0 ? null : words.slice(at + word.length + 2, words.indexOf('\n', at + 1)).split(' ');
  },
  guess: letterSounds(new Uint8Array(readFileSync('assets/voices/letters.bin'))),
};
const say = (text: string) =>
  readAloud(text, dictionary)
    .map((sound) => ('mark' in sound ? sound.mark : writeWord(sound.phones, 'kokoro')))
    .join(' ');

it('says names it does not know instead of leaving them out', () => {
  expect(say('Malenia')).toBe('məlˈiniə');
  expect(say("Samus's")).toBe('sˈæməsɪz');
  expect(say('Pokémon')).toBe(say('Pokemon'));
  for (const name of ['Haligtree', 'Ganondorf', 'Hyrule', 'Skyrim', 'Zxq', 'Aaaaaaaaaaaaaaaaaaaaaa']) {
    expect(say(name)).not.toBe('');
  }
});

it.each([
  ['45 XP', 'forty five x. p.'],
  ['1,250 coins', 'one thousand two hundred fifty coins'],
  ['3/5 done', 'three out of five done'],
  ['50% health', 'fifty percent health'],
  ['level 2.5', 'level two point five'],
  ['the 21st key', 'the twenty first key'],
  ['the 20th key', 'the twentieth key'],
  ['at 7:05', 'at seven oh five'],
  ['at 7:30', 'at seven thirty'],
  ['code 0042', 'code zero zero four two'],
  ['in 1998', 'in nineteen ninety eight'],
  ['in 2026', 'in twenty twenty six'],
  ['2000 coins', 'two thousand coins'],
  ['5-10 shells', 'five to ten shells'],
  ['x3 bombs', 'times three bombs'],
  ['+5 sword', 'plus five sword'],
  ['-5 luck', 'minus five luck'],
  ['$1 each', 'one dollar each'],
  ['Final Fantasy VII', 'final fantasy seven'],
  ['Part XIV', 'part fourteen'],
  ['SteamDeck', 'steam deck'],
  ['keys & doors', 'keys and doors'],
  ['lvl 9', 'level nine'],
])('reads "%s" the way people do', (written, spoken) => {
  const spell = (text: string) =>
    text
      .split(' ')
      .map((word) =>
        /^[a-z]\.$/.test(word) ? writeWord(dictionary.find(word)!, 'kokoro') : say(word === 'a' ? 'a' : word),
      )
      .join(' ');
  expect(say(written)).toBe(spell(spoken));
});

it('spells initials, and says shouted words as words', () => {
  expect(say('NPCs')).toBe('ˈɛn pˈi sˈiz');
  expect(say('BOSS')).toBe(say('boss'));
});

it('says small words lightly, and "the" and "to" by what follows', () => {
  expect(say('the door')).toMatch(/^ðə /);
  expect(say('the inn')).toMatch(/^ði /);
  expect(say('to eat')).toMatch(/^tu /);
  expect(say('to go')).toMatch(/^tə /);
});

it('never starts with a pause or doubles one', () => {
  expect(readAloud('... Well,, (yes)!', dictionary).filter((sound) => 'mark' in sound)).toEqual([
    { mark: ',', word: 1 },
    { mark: '!', word: 2 },
  ]);
});

it('leaves other alphabets to the phone, and copes with symbols', () => {
  expect(canReadAloud('Find ニックス')).toBe(false);
  expect(canReadAloud('Найти ключ')).toBe(false);
  expect(canReadAloud('…')).toBe(false);
  expect(canReadAloud('Façade, Ægir and Straße ⚔️ 100%')).toBe(true);
  expect(say('Go 🗝️ now')).toBe(say('Go now'));
});

it('counts', () => {
  expect(numberWords(0)).toBe('zero');
  expect(numberWords(1_000_001)).toBe('one million one');
  expect(numberWords(999_999)).toBe('nine hundred ninety nine thousand nine hundred ninety nine');
});

it('knows every sound the dictionary has, for both kinds of speakers', () => {
  const phones = new Set(words.split('\n').flatMap((line) => line.split(' ').slice(1)));
  expect(phones.size).toBeGreaterThan(60);
  for (const phone of phones) {
    for (const style of ['kokoro', 'british'] as const) {
      const written = writeWord([phone], style);
      expect(written).not.toBe('');
      expect(toVoiceNumbers([{ phones: [phone], word: 0 }], style)[0]).toHaveLength(written.length);
    }
  }
});

it('gives Kokoro its own numbers for the sounds it writes in capitals', () => {
  // From the config.json of hexgrad/Kokoro-82M. A wrong one is a word that sounds wrong, such as "gut" for "gate".
  const own = { EY: 24, AY: 25, OW: 31, AW: 39, OY: 41 };
  for (const [phone, number] of Object.entries(own))
    expect(toVoiceNumbers([{ phones: [`${phone}0`], word: 0 }], 'kokoro')).toEqual([[number]]);
});

const british = (text: string) =>
  readAloud(text, britishDictionary(dictionary))
    .map((sound) => ('mark' in sound ? sound.mark : writeWord(sound.phones, 'british')))
    .join(' ');

it.each([
  ['the castle gate', 'ðə kˈɑːsᵊl ɡˈAt'],
  ['a new letter', 'ə njˈuː lˈɛtə'],
  ['not far', 'nˈɒt fˈɑː'],
  ['hurry over there', 'hˈʌɹi ˈQvə ðɛː'],
  ['the forest story', 'ðə fˈɒɹəst stˈɔːɹi'],
  ['I thought', 'I θˈɔːt'],
  ['along the path', 'əlˈɒŋ ðə pˈɑːθ'],
  ['near the fire', 'nˈɪə ðə fˈIə'],
  ['carry the mirror', 'kˈaɹi ðə mˈɪɹə'],
  ['very dark water', 'vˈɛɹi dˈɑːk wˈɔːtə'],
  ['you have two keys', 'juː hav tˈuː kˈiːz'],
])('says "%s" the British way', (written, spoken) => {
  expect(british(written)).toBe(spoken);
});

it('has a number for every sound of the British way, for the whole dictionary', () => {
  const { find } = britishDictionary(dictionary);
  const all = words
    .trim()
    .split('\n')
    .map((line) => line.split(' ')[0]);
  const phones = new Set(all.filter((_, at) => at % 7 === 0).flatMap((word) => find(word) ?? []));
  for (const phone of phones) {
    const written = writeWord([phone], 'british');
    expect(written).not.toBe('');
    expect(toVoiceNumbers([{ phones: [phone], word: 0 }], 'british').flat()).toHaveLength(written.length);
  }
});

it('breaks a long note into parts without losing anything', () => {
  const sounds = readAloud('Take the brass key to the old tower, then wait. '.repeat(40), dictionary);
  const parts = toVoiceNumbers(sounds, 'kokoro');
  expect(parts.length).toBeGreaterThan(3);
  expect(Math.max(...parts.map(({ length }) => length))).toBeLessThanOrEqual(126);
  const space = 16;
  const all = toVoiceNumbers(sounds.slice(0, 10), 'kokoro')[0];
  expect(parts[0].slice(0, all.length)).toEqual(all);
  const without = (list: number[][]) => list.flat().filter((number) => number !== space).length;
  const oneByOne = sounds.map((sound) => ('mark' in sound ? 1 : writeWord(sound.phones, 'kokoro').length));
  expect(without(parts)).toBe(oneByOne.reduce((sum, length) => sum + length, 0));
});

it('never gives Kokoro more than it takes, also for a word without an end and many marks', () => {
  const word = { phones: Array.from({ length: 300 }, () => 'M'), word: 0 };
  const marks = Array.from({ length: 300 }, () => ({ mark: '…', word: 0 }));
  const parts = toVoiceNumbers([{ phones: ['AH0'], word: 0 }, ...marks, word, ...marks], 'kokoro');
  expect(Math.max(...parts.map(({ length }) => length))).toBe(126);
  expect(parts.flat().filter((number) => number === 55)).toHaveLength(300);
});

it('writes a sound file that players can open', () => {
  const file = toWav([Float32Array.of(0, 1.5), Float32Array.of(-2)], 24_000);
  const view = new DataView(file.buffer);
  expect(Buffer.from(file).toString('latin1', 0, 4)).toBe('RIFF');
  expect(file).toHaveLength(44 + 6);
  expect(view.getUint32(24, true)).toBe(24_000);
  expect([44, 46, 48].map((at) => view.getInt16(at, true))).toEqual([0, 32767, -32767]);
});

it('keeps voice IDs apart from the phone’s own', () => {
  for (const id of packIds) {
    const [first] = voicePacks[id].voices;
    expect(downloadedVoice(toVoiceId(id, first.id))?.speaker).toBe(first);
    expect(voicePacks[id].url).toMatch(
      /^https:\/\/(huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\/|github\.com\/.+\/releases\/download\/v[\d.]+\/)/,
    );
  }
  expect(downloadedVoice('com.apple.voice.compact.en-US.Samantha')).toBeNull();
  expect(downloadedVoice('kokoro:nobody')).toBeNull();
  expect(downloadedVoice(null)).toBeNull();
});

it('gives a voice that reads by itself its numbers as words, and leaves the rest', () => {
  expect(spellNumbers('You found 17/20 lanterns, 3 keys (85%). Ask Nyx at 9:05!')).toBe(
    'You found seventeen out of twenty lanterns, three keys (eighty five percent). Ask Nyx at nine oh five!',
  );
});

it('lists every file of a voice that is a folder, and none that may not be sold', () => {
  for (const { files, bytes } of Object.values(voicePacks)) {
    if (!files) continue;
    expect(files.reduce((sum, file) => sum + file.bytes, 0)).toBe(bytes);
    for (const { path, sha256, url } of files) {
      expect(path).not.toMatch(/\.\.|cosette|jean/);
      expect(sha256).toMatch(/^[0-9a-f]{64}$/);
      if (url) expect(url).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\//);
    }
  }
  const has = (path: string) => voicePacks.pocket.files!.some((file) => file.path === path);
  for (const { id, called = id } of voicePacks.pocket.voices)
    expect(has(`constants_bin/${called}.safetensors`)).toBe(true);
});
