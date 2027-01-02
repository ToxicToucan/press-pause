/** A long PDF is read while its next pages still come in. */
import { act, render } from '@testing-library/react-native';
import * as Speech from 'expo-speech';

import type { VoiceChoice } from '@/domain/listen/voice';
import { useNarrator } from '@/state/listen/narrator';

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'a', name: 'Ada', language: 'en-US', quality: 'Default' },
  ]),
}));
const speak = jest.mocked(Speech.speak);
const said = () => speak.mock.calls.map(([text]) => text);
const event = (name: 'onStart' | 'onDone') =>
  act(async () => (speak.mock.calls.at(-1)![1] as Record<string, () => void>)[name]());

const voice: VoiceChoice = { voiceId: null, speed: 'normal', sayAs: [], skip: 5 };
let narrator: ReturnType<typeof useNarrator>;
function Page({ texts, more }: { texts: string[]; more?: 'coming' | 'all' }) {
  const lines = texts.map((text, at) => ({ id: String(at), text, source: null }));
  narrator = useNarrator(lines, voice, undefined, more);
  return null;
}
beforeEach(() => speak.mockClear());

it('goes on with lines that were added while it talked, and waits for those that still come', async () => {
  const page = await render(<Page texts={['One.']} more="coming" />);
  await act(async () => narrator.play());
  await event('onStart');
  await page.rerender(<Page texts={['One.', 'Two.']} more="coming" />);
  expect(narrator.state).toBe('playing');
  await event('onDone');
  await event('onStart');
  await event('onDone');
  // Nothing is left for now, so it waits.
  expect(said()).toEqual(['One.', 'Two.']);
  expect(narrator).toMatchObject({ state: 'playing', isPreparing: true });
  await page.rerender(<Page texts={['One.', 'Two.', 'Three.']} more="all" />);
  expect(said()).toEqual(['One.', 'Two.', 'Three.']);
  await event('onStart');
  await event('onDone');
  expect(narrator.state).toBe('finished');
});

it('ends when the last page brings nothing more', async () => {
  const page = await render(<Page texts={['One.']} more="coming" />);
  await act(async () => narrator.play());
  await event('onStart');
  await event('onDone');
  expect(narrator.state).toBe('playing');
  await page.rerender(<Page texts={['One.']} more="all" />);
  expect(narrator.state).toBe('finished');
});

it('can pause while it waits, and then goes on with the next page', async () => {
  const page = await render(<Page texts={['One.']} more="coming" />);
  await act(async () => narrator.play());
  await event('onStart');
  await event('onDone');
  await act(async () => narrator.pause());
  await page.rerender(<Page texts={['One.', 'Two.']} more="all" />);
  expect(said()).toEqual(['One.']);
  await act(async () => narrator.resume());
  expect(said()).toEqual(['One.', 'Two.']);
});

it('still stops when a page changes in any other way', async () => {
  const page = await render(<Page texts={['One.', 'Two.']} />);
  await act(async () => narrator.play());
  await event('onStart');
  await page.rerender(<Page texts={['One.', 'Two.', 'Three.']} />);
  expect(narrator.state).toBe('idle');
  await act(async () => narrator.play());
  await page.rerender(<Page texts={['Other.', 'Two.', 'Three.']} more="all" />);
  expect(narrator.state).toBe('idle');
});
