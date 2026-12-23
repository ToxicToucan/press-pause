import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { Statement } from '@/domain/narration';
import { toSpeech, usualLanguage, voiceSpeeds, type PhoneVoice, type VoiceChoice } from '@/domain/voice';

export type NarratorState = 'idle' | 'playing' | 'paused' | 'finished' | 'unavailable';

/** Voices live on the phone, so nothing is sent anywhere. */
const phoneVoices = async (): Promise<PhoneVoice[]> =>
  (await Speech.getAvailableVoicesAsync()).map(({ identifier, name, language, quality }) => ({
    id: identifier,
    name,
    language,
    // expo-speech calls Premium voices ordinary ones, but their names give them away.
    better: quality === Speech.VoiceQuality.Enhanced || identifier.startsWith('com.apple.voice.premium'),
  }));

/** Undefined while they load. Empty when the phone has none. */
export function usePhoneVoices(): PhoneVoice[] | undefined {
  const [voices, setVoices] = useState<PhoneVoice[]>();
  useEffect(() => {
    let isShown = true;
    const load = () =>
      phoneVoices().then(
        (found) => isShown && setVoices(found),
        () => isShown && setVoices([]),
      );
    void load();
    // One can be added in the phone's settings and picked right after.
    const listener = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load();
    });
    return () => {
      isShown = false;
      listener.remove();
    };
  }, []);
  return voices;
}

type Say = (text: string, events?: Pick<Speech.SpeechOptions, 'onDone' | 'onError'>) => void;

/** A way to say things as the player likes it. Null when the phone has no voice. */
async function speaker({ voiceId, speed, sayAs }: VoiceChoice): Promise<Say | null> {
  const voices = await phoneVoices();
  if (voices.length === 0) return null;
  // One that was removed from the phone would fail, so the phone picks another.
  const voice = voices.find(({ id }) => id === voiceId);
  const options = {
    language: voice?.language ?? usualLanguage,
    voice: voice?.id,
    rate: voiceSpeeds[speed].rate,
  };
  return (text, events) => Speech.speak(toSpeech(text, sayAs), { ...options, ...events });
}

/** The newest one wins, however fast voices are tapped. */
let latest = 0;

export async function sayOnce(text: string, choice: VoiceChoice): Promise<void> {
  const mine = ++latest;
  await Speech.stop();
  const say = await speaker(choice);
  if (mine === latest) say?.(text);
}

export function stopTalking() {
  latest += 1;
  void Speech.stop();
}

/**
 * Reads statements aloud one after another. Changing them, such as by an edit or by hiding
 * something, stops the voice, so it never goes on with old words. So does leaving the page.
 */
export function useNarrator(statements: Statement[], choice: VoiceChoice | undefined) {
  const [state, setState] = useState<NarratorState>('idle');
  const [index, setIndex] = useState(0);
  // Each start gets a number, so a late answer from an old one is ignored.
  const run = useRef(0);
  const words = statements.map(({ id, text }) => `${id} ${text}`).join('\n');

  const stop = useCallback(() => {
    run.current += 1;
    setState((now) => (now === 'unavailable' ? now : 'idle'));
    setIndex(0);
    void Speech.stop();
  }, []);

  const [spoken, setSpoken] = useState(words);
  if (spoken !== words) {
    setSpoken(words);
    setIndex(0);
    if (state !== 'unavailable') setState('idle');
  }
  useEffect(
    () => () => {
      run.current += 1;
      void Speech.stop();
    },
    [words],
  );

  const speak = async (from: number) => {
    if (!choice) return;
    const mine = ++run.current;
    const isCurrent = () => run.current === mine;
    setState('playing');
    setIndex(from);
    const fail = () => {
      if (isCurrent()) setState('unavailable');
    };
    const say = (at: number, speech: Say) => {
      if (!isCurrent()) return;
      if (at >= statements.length) {
        setState('finished');
        setIndex(0);
        return;
      }
      setIndex(at);
      speech(statements[at].text, { onDone: () => say(at + 1, speech), onError: fail });
    };
    try {
      await Speech.stop();
      const speech = await speaker(choice);
      if (!speech) return fail();
      say(from, speech);
    } catch {
      fail();
    }
  };

  const pause = useCallback(() => {
    setState((now) => (now === 'playing' ? 'paused' : now));
    void Speech.pause();
  }, []);

  // iOS cuts the voice off when the app goes to the background, so the page says paused.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (next) => {
      if (next === 'background') pause();
    });
    return () => listener.remove();
  }, [pause]);

  return {
    state,
    index,
    play: () => void speak(0),
    pause,
    /** From the start of the sentence it stopped in, which is easier to follow than half of it. */
    resume: () => void speak(index),
    stop,
  };
}
