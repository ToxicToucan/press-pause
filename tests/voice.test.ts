import { speechOf } from '@/domain/listen/speech';
import {
  addSayAs,
  androidVoices,
  toSayAs,
  toVoiceSpeed,
  voicesFor,
  accentsOf,
  type SayAs,
} from '@/domain/listen/voice';

const toSpeech = (text: string, sayAs: SayAs[]) => speechOf(text, sayAs).text;

const list = [
  { word: 'Nyx', say: 'Nicks' },
  { word: 'Nyx Gate', say: 'the gate of Nicks' },
  { word: '月', say: 'tsuki' },
];

it('O: says whole names the way they are written down, whatever the capitals', () => {
  expect(toSpeech('NYX left. Nyxian ruins, nyx’s key.', list)).toBe('Nicks left. Nyxian ruins, Nicks’s key.');
  expect(toSpeech('Open the Nyx Gate', list)).toBe('Open the the gate of Nicks');
  // Japanese has no spaces to go by.
  expect(toSpeech('赤い月の夜', list)).toBe('赤いtsukiの夜');
  // What it says isn't changed again.
  expect(
    toSpeech('A B', [
      { word: 'A', say: 'B' },
      { word: 'B', say: 'C' },
    ]),
  ).toBe('B C');
  expect(toSpeech('Nothing 🌙 here', list)).toBe('Nothing 🌙 here');
});

it('replaces a word that is on the list already, and wants both parts', () => {
  expect(addSayAs(list, { word: ' nyx ', say: 'Nix' }).filter(({ say }) => /Ni/.test(say))).toHaveLength(2);
  expect(() => addSayAs(list, { word: '', say: 'x' })).toThrow('Write the name first.');
  expect(() => addSayAs(list, { word: 'x', say: ' ' })).toThrow('Write how to say it.');
});

it('reads damaged settings as nothing', () => {
  expect(toSayAs('{')).toEqual([]);
  expect(toSayAs('[null, 3, {"word":"a"}, {"word":"a","say":"b"}]')).toEqual([{ word: 'a', say: 'b' }]);
  expect(toVoiceSpeed('warp')).toBe('normal');
});

it('puts English and better voices first, and joke voices last', () => {
  const voice = (id: string, name: string, language = 'en-US', better = false) => ({
    id,
    name,
    language,
    better,
  });
  const voices = [
    voice('com.apple.speech.synthesis.voice.Bells', 'Bells'),
    voice('com.apple.voice.compact.en-US.Samantha', 'Samantha'),
    voice('com.apple.voice.enhanced.en-US.Zoe', 'Zoe', 'en-US', true),
    voice('com.apple.voice.compact.ja-JP.Kyoko', 'Kyoko', 'ja-JP'),
    voice('com.apple.voice.compact.en-GB.Daniel', 'Daniel', 'en-GB'),
  ];
  expect(voicesFor(voices, 'en-US').map(({ name }) => name)).toEqual(['Zoe', 'Samantha', 'Bells']);
  expect(accentsOf(voices).map(({ label }) => label)).toEqual([
    'American English',
    'British English',
    'Japanese',
  ]);
});

test('Android voices get a number, and those that use the internet are left out', () => {
  const ids = [
    'en-us-x-iom-local',
    'en-US-language',
    'en-us-x-iob-network',
    'en-us-x-iob-local',
    'de-de-x-deb-local',
  ];
  const voices = ids.map((id) => ({
    id,
    name: id,
    language: id.startsWith('de') ? 'de-DE' : 'en-US',
    better: true,
  }));
  expect(androidVoices(voices).map(({ id, name }) => `${name} ${id}`)).toEqual([
    'Voice 1 de-de-x-deb-local',
    'Voice 1 en-US-language',
    'Voice 2 en-us-x-iob-local',
    'Voice 3 en-us-x-iom-local',
  ]);
});
