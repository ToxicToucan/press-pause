import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { Statement } from '@/domain/narration';

export type NarratorState = 'idle' | 'playing' | 'paused' | 'finished' | 'unavailable';

/** The words around the player's own are English, so the voice is too. */
const language = 'en-US';

/** Whether this phone can read aloud. Voices live on the phone, so nothing is sent anywhere. */
async function hasVoice(): Promise<boolean> {
  return (await Speech.getAvailableVoicesAsync()).length > 0;
}

/**
 * Reads statements aloud one after another. Changing them, such as by an edit or by hiding
 * something, stops the voice, so it never goes on with old words. So does leaving the page.
 */
export function useNarrator(statements: Statement[]) {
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
    const mine = ++run.current;
    const isCurrent = () => run.current === mine;
    setState('playing');
    setIndex(from);
    const fail = () => {
      if (isCurrent()) setState('unavailable');
    };
    const say = (at: number) => {
      if (!isCurrent()) return;
      if (at >= statements.length) {
        setState('finished');
        setIndex(0);
        return;
      }
      setIndex(at);
      Speech.speak(statements[at].text, { language, onDone: () => say(at + 1), onError: fail });
    };
    try {
      await Speech.stop();
      if (!(await hasVoice())) return fail();
      say(from);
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
