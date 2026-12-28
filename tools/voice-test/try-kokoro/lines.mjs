import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { britishDictionary } from '../../../src/domain/british.ts';
import { letterSounds, unpackNumbers } from '../../../src/domain/letter-sounds.ts';
import { readAloud } from '../../../src/domain/read-aloud.ts';
import { toVoiceNumbers } from '../../../src/domain/voice-sounds.ts';
import packs from '../../../src/domain/voice-packs.json' with { type: 'json' };
const at = (path) => new URL(path, import.meta.url);
const words = readFileSync(at('../../../assets/voices/words.txt'), 'utf8');
const american = {
  find: (word) => {
    const i = words.indexOf(`\n${word} `);
    return i < 0 ? null : words.slice(i + word.length + 2, words.indexOf('\n', i + 1)).split(' ');
  },
  guess: letterSounds(readFileSync(at('../../../assets/voices/letters.bin'))),
};
const texts = readFileSync(at('../text.txt'), 'utf8').trim().split('\n').slice(0, 3);
const out = {};
for (const { id, style = 'kokoro' } of packs.kokoro.voices) {
  const [table] = unpackNumbers(readFileSync(at(`../../../assets/voices/${id}.bin`)), [510 * 256], Int16Array);
  const said = style === 'british' ? britishDictionary(american) : american;
  out[id] = texts.flatMap((text) => toVoiceNumbers(readAloud(text, said), style)).map((numbers) => ({
    numbers, style: [...table.subarray(numbers.length * 256, numbers.length * 256 + 256)],
  }));
}
mkdirSync('work', { recursive: true });
writeFileSync('work/lines.json', JSON.stringify(out));
writeFileSync('work/text.txt', texts.join('\n'));
writeFileSync('work/files.txt', packs.kokoro.files.map(({ path, sha256 }) => `${sha256} ${packs.kokoro.url}${path} ${path}`).join('\n') + '\n');
