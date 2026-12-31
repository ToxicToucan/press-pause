import { readFileSync } from 'node:fs';

import { PokkaPieces } from '@/domain/listen/pokka-pieces';
import { listVoices, packIds, toFavoriteVoices, voiceGroups, voicePacks } from '@/domain/listen/voice-packs';
import { wordPlaces } from '@/domain/listen/word-places';
import { kokoroTimes, pokkaTimes, startOfWord, wordNow } from '@/domain/listen/word-times';

/** A part as Pokka's Swift code writes it. */
const part = (kind: string, body: Uint8Array) => {
  const all = new Uint8Array(5 + body.length);
  all[0] = kind.charCodeAt(0);
  new DataView(all.buffer).setUint32(1, body.length, true);
  all.set(body, 5);
  return all;
};
const words = (list: number[][]) => part('W', new TextEncoder().encode(JSON.stringify(list)));

it('puts together what Pokka gives, wherever it is cut, and believes the last time of a word', () => {
  const sound = new Uint8Array(Int16Array.of(32_767, 0, -32_767).buffer);
  const all = [
    words([[0, 3, 0.1, 0.3]]),
    part('S', sound),
    words([
      [0, 3, 0.2, 0.4],
      [4, 8, 0.5, 0.9],
    ]),
    part('S', sound),
    part('E', new Uint8Array(0)),
  ];
  const bytes = all.flatMap((one) => [...one]);
  for (const size of [1, 7, 1000]) {
    const pieces = new PokkaPieces();
    for (let at = 0; at < bytes.length; at += size) pieces.take(Uint8Array.from(bytes.slice(at, at + size)));
    expect(pieces.isEnded).toBe(true);
    const { samples, words: heard } = pieces.result();
    expect([...samples]).toEqual([1, 0, -1, 1, 0, -1]);
    const times = pokkaTimes('The lamp.', heard);
    expect(times).toEqual([
      { word: 0, at: 0.2 },
      { word: 1, at: 0.5 },
    ]);
    expect(wordNow(times, 0)).toBe(0);
    expect(wordNow(times, 0.47)).toBe(1);
    expect(startOfWord(times, 0.7)).toBeCloseTo(0.46);
  }
  expect(wordNow([], 1)).toBeNull();
});

it('adds up how long Kokoro’s sounds take, over several pieces', () => {
  const pieces = [
    { numbers: [1, 2, 3], words: [0, -1, 1] },
    { numbers: [4], words: [2] },
  ];
  // Where the piece starts, how many numbers come, and those: one for each sound and one at both ends.
  const timing = Int32Array.of(0, 5, 7, 4, 2, 4, 3, 12_000, 3, 7, 4, 3);
  expect(kokoroTimes(pieces, timing)).toEqual([
    { word: 0, at: 0.1 },
    { word: 1, at: expect.closeTo(0.25) },
    { word: 2, at: expect.closeTo(0.6) },
  ]);
});

it('finds the said words between the signs on the page', () => {
  const text = 'See **Nyx** and https://a.example now';
  const shown = [
    { from: 0, to: 4 },
    { from: 6, to: 9 },
    { from: 11, to: text.length },
  ];
  const places = wordPlaces(text, shown, 'See Nyx and a link now.');
  expect(places.map((place) => place && text.slice(place.from, place.to))).toEqual([
    'See',
    'Nyx',
    'and',
    null,
    null,
    'now',
  ]);
});

it('has every voice under one of the four headings, and good ones with a star', () => {
  const all = listVoices(packIds);
  expect(all).toHaveLength(31);
  for (const { group } of all) expect(voiceGroups).toContain(group);
  const ids = all.map(({ voiceId }) => voiceId);
  for (const id of toFavoriteVoices(null)) expect(ids).toContain(id);
  expect(toFavoriteVoices('[]')).toEqual([]);
  expect(toFavoriteVoices('{')).toEqual(toFavoriteVoices(null));
});

it('says about Reaper and Narrator what their own files say', () => {
  for (const id of ['reaper', 'narrator'] as const) {
    const bytes = readFileSync(`assets/voices/pokka/${id}.bin`);
    const size = Number(bytes.readBigUInt64LE(0));
    const { __metadata__: about } = JSON.parse(bytes.toString('utf8', 8, 8 + size));
    const speaker = voicePacks.pokka.voices.find((one) => one.id === id)!;
    expect(about.name).toBe(speaker.name);
    expect(about.accent).toBe('en-GB');
    expect(speaker.called).toMatch(/^en-gb/);
    expect(Number(about.temperature)).toBe(speaker.temperature);
    // Pauses or a filter would have to be handed to Pokka too. See `finish` in state/listen/pokka.ts.
    expect(Object.keys(about).sort()).toEqual(['accent', 'name', 'temperature']);
  }
});
