import { readFileSync } from 'node:fs';

import { britishDictionary } from '@/domain/listen/british';
import { letterSounds } from '@/domain/listen/letter-sounds';
import { readAloud, type Dictionary } from '@/domain/listen/read-aloud';
import { letterOf, speechOf, wordAt } from '@/domain/listen/speech';

// The reading test: made-up lines, and exactly what every voice gets for them.
it.each([
  ['It costs $3.50 now.', 'It costs 3 dollars and 50 cents now.'],
  ['Only $0.99, or £1.01!', 'Only 99 cents, or 1 pound and 1 penny!'],
  ['They raised $3.5 million.', 'They raised 3.5 million dollars.'],
  ['A $5 fee', 'A 5 dollar fee'],
  ['Due 12/25/2026, sent 2026-01-02.', 'Due December 25th 2026, sent January 2nd 2026.'],
  ['It is 10 cm wide and 1 kg.', 'It is 10 centimeters wide and 1 kilogram.'],
  ['60mph, 5GB and 20°C', '60 miles per hour, 5 gigabytes and 20 degrees Celsius'],
  ['At 7:30pm or 9 a.m. on Monday', 'At 7:30 P M or 9 A M on Monday'],
  ['See Fig. 3 and p. 12.', 'See figure 3 and page 12.'],
  ['No. 5 is out. No. It is not.', 'number 5 is out. No. It is not.'],
  ['Items, e.g. keys, bombs, etc.', 'Items, for example keys, bombs, et cetera.'],
  ['Dr. Vale lives on Oak St. near St. Mira.', 'Doctor Vale lives on Oak Street near Saint Mira.'],
  ['J. K. Moss met Anna B. Reed in the 1980s.', 'J K Moss met Anna B Reed in the 19 eighties.'],
  // What only players write.
  [
    'Found 3/5 shrines, 1/2 keys and 17 / 20 gems',
    'Found 3 out of 5 shrines, 1 out of 2 keys and 17 out of 20 gems',
  ],
  ['Lv. 5, lvl 9 and Lvl12 at 50 %', 'level 5, level 9 and level 12 at 50 percent'],
  [
    'x3 bombs, 10x speed, +5 sword and -2 luck',
    'times 3 bombs, 10 times speed, plus 5 sword and minus 2 luck',
  ],
  ['Press B. Then hold L. Now go.', 'Press B. Then hold L. Now go.'],
  ['Sold for 500 g with 5k left', 'Sold for 500 g with 5 thousand left'],
  ['2B is in room 3M, 1.5M away', '2B is in room 3M, 1.5 million away'],
  ['A 4K screen, safe code 451-0451', 'A 4K screen, safe code 4 5 1, 0 4 5 1'],
  ['Add ½ cup, 24/7', 'Add one half cup, 24 7'],
  ['Played 2h 30m, then 1h5m.', 'Played 2 hours 30 minutes, then 1 hour 5 minutes.'],
  ['Done in 5m 30s, 30m away', 'Done in 5 minutes 30 seconds, 30 meters away'],
  ['Patch v1.2.3 of 31.12.2026', 'Patch v1 point 2 point 3 of December 31st 2026'],
  ['A 50/50 chance in New Game+ at 16:9', 'A 50 50 chance in New Game plus at 16 to 9'],
  ['Take door B. Then go to Floor C. Now rest.', 'Take door B. Then go to Floor C. Now rest.'],
  ['鍵を探す。', '鍵を探す。'],
])('says "%s"', (written, spoken) => {
  expect(speechOf(written, []).text).toBe(spoken);
});

it('knows which word of the page each spoken word stands for', () => {
  const line = 'Nyx  sold the old lamp for $3.50 today.';
  const { text, from } = speechOf(line, [
    { word: 'Nyx', say: 'the lady Nicks' },
    { word: 'old lamp', say: 'lantern' },
  ]);
  expect(text).toBe('the lady Nicks sold the lantern for 3 dollars and 50 cents today.');
  const written = line.split(/\s+/);
  const shown = (said: string) => written[from[wordAt(text, text.indexOf(said))]];
  expect(shown('lady')).toBe('Nyx');
  expect(shown('sold')).toBe('sold');
  expect(shown('lantern')).toBe('old');
  expect(shown('for 3')).toBe('for');
  expect(shown('cents')).toBe('$3.50');
  expect(shown('today')).toBe('today.');
  expect(letterOf(text, wordAt(text, text.indexOf('ollars')))).toBe(text.indexOf('dollars'));
});

it('leaves numbers alone for a voice of another language', () => {
  expect(speechOf('Kostet $5, 3/5 fertig', [], false).text).toBe('Kostet $5, 3/5 fertig');
});

const list = readFileSync('assets/voices/words.txt', 'utf8');
const american: Dictionary = {
  find: (word) => {
    const at = list.indexOf(`\n${word} `);
    return at < 0 ? null : list.slice(at + word.length + 2, list.indexOf('\n', at + 1)).split(' ');
  },
  guess: letterSounds(new Uint8Array(readFileSync('assets/voices/letters.bin'))),
};
const phonesOf = (text: string, word: string, from = american) => {
  const words = text.split(' ');
  const at = words.findIndex((one) => one.toLowerCase().startsWith(word));
  const sound = readAloud(words, from).find((one) => one.word === at)!;
  return 'phones' in sound ? sound.phones.join(' ') : '';
};

it.each([
  ['You can read this today', 'read', 'R IY1 D'],
  ['Read the sign at the gate', 'read', 'R IY1 D'],
  ['I have never read it', 'read', 'R EH1 D'],
  ['Mira read the letter', 'read', 'R EH1 D'],
  ['The wind blew all night', 'wind', 'W IH1 N D'],
  ['Remember to wind the clock', 'wind', 'W AY1 N D'],
  ['The paths wind down the hill', 'wind', 'W AY1 N D'],
  ['The birds live in the roof', 'live', 'L IH1 V'],
  ['Only three lives left', 'lives', 'L AY1 V Z'],
  ['They want to record a song', 'record', 'R AH0 K AO1 R D'],
  ['Please close the door', 'close', 'K L OW1 Z'],
  ['The shop is close to us', 'close', 'K L OW1 S'],
  ['Use the back door', 'use', 'Y UW1 Z'],
  ['It is of no use', 'use', 'Y UW1 S'],
  ['Upgrade the bow at the smith', 'bow', 'B OW1'],
  ['You have to bow first', 'bow', 'B AW1'],
])('in "%s" says "%s" as %s', (text, word, phones) => {
  expect(phonesOf(text, word)).toBe(phones);
});

it('says them the British way for a British voice', () => {
  expect(phonesOf('She broke the record', 'record', britishDictionary(american))).toBe('R EH1 K AH0 D');
});
