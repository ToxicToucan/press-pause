/**
 * Runs the microphone for talking instead of typing. The phone or the PC turns speech into text by itself,
 * and no sound leaves it.
 */

import * as Speech from 'expo-speech';

import { isDesktop } from '@/config/desktop';
import { hear, nothingHeard, pickLanguage, wordsOf } from '@/domain/writing/dictation';

import { whenPutAway } from './when-put-away';
import { microphone } from './microphone';

export const canDictate = microphone !== null;

export type DictationProblem = 'denied' | 'missing' | 'unavailable' | 'interrupted' | 'silence';

type Events = {
  /** The microphone is on. */
  onStart: () => void;
  /** Everything said since the start, each time it changes. */
  onWords: (words: string) => void;
  /** Called once, also after `cancel`. What was heard before a problem still counts. */
  onEnd: (problem: DictationProblem | null) => void;
};

export type Dictation = {
  /** Finishes the last words first. */
  stop: () => void;
  /** Ends at once. Nothing arrives after this. */
  cancel: () => void;
};

/** Nobody leaves the microphone on by accident. */
const longestSilence = 20_000;
/** For the last words. A PC types them up once more with care. */
const patience = isDesktop ? 15_000 : 3_000;

let current: Dictation | null = null;
/** Settles when the last words are in. */
let finished: Promise<void> = Promise.resolve();
/** Settles when the phone has let go of the microphone. */
let released: Promise<void> = Promise.resolve();

const problems: Record<string, DictationProblem | null> = {
  'not-allowed': 'denied',
  interrupted: 'interrupted',
  'no-speech': 'silence',
  'no-microphone': 'missing',
  aborted: null,
};

/** Stops listening and waits for the last words, which come a moment after it stops. */
export function finishTalking(): Promise<void> {
  current?.stop();
  return finished;
}

/**
 * Types up speech on the phone itself. Nothing is sent or recorded: when the phone can't do
 * it alone, it fails instead. One at a time, so a new one ends the one before.
 */
export function dictate(names: () => Promise<string[]>, { onStart, onWords, onEnd }: Events): Dictation {
  current?.cancel();
  const before = released;
  let over = false;
  let started = false;
  let heard = nothingHeard;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let problem: DictationProblem | null = null;
  let release = () => {};
  let settle = () => {};
  finished = new Promise((resolve) => {
    settle = resolve;
  });
  const listeners: { remove: () => void }[] = [];

  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    stopWaiting();
    if (current === mine) current = null;
    onEnd(wordsOf(heard) && problem === 'silence' ? null : problem);
    settle();
  };
  let hasLetGo = false;
  const letGo = () => {
    // A second time would turn the sound off under whoever uses it by then.
    if (hasLetGo) return;
    hasLetGo = true;
    listeners.forEach((listener) => listener.remove());
    // The game's sound or music can come back.
    try {
      microphone?.setAudioSessionActiveIOS(false, { notifyOthersOnDeactivation: true });
    } catch {
      // Something else is using the sound already.
    }
    release();
  };
  /** The last words can still come after a stop, and must not make it wait longer. */
  let isStopping = false;
  const waitForWords = () => {
    if (isStopping) return;
    clearTimeout(timer);
    timer = setTimeout(() => mine.stop(), longestSilence);
  };

  const mine: Dictation = {
    stop: () => {
      if (over) return;
      if (!started) return mine.cancel();
      if (isStopping) return;
      isStopping = true;
      clearTimeout(timer);
      timer = setTimeout(() => mine.cancel(), patience);
      microphone?.stop();
    },
    cancel: () => {
      if (over) return;
      problem = null;
      finish();
      if (!started) return;
      microphone?.abort();
      // In case the phone never says that it ended.
      setTimeout(letGo, patience);
    },
  };
  current = mine;
  const stopWaiting = whenPutAway(() => mine.stop());

  /** Everything before the first word: asking for the microphone, and the names it should know. */
  async function begin() {
    if (!microphone) throw new Error('This build has no microphone.');
    await before;
    if (over) return;
    if (!(await microphone.requestMicrophonePermissionsAsync()).granted) {
      problem = 'denied';
      return finish();
    }
    if (over) return;
    if (!microphone.supportsOnDeviceRecognition()) throw new Error('This phone can’t type up speech alone.');
    const [{ locales }, contextualStrings] = await Promise.all([
      microphone.getSupportedLocales({}),
      // Knowing the names only helps.
      names().catch(() => []),
      // Or it would hear the recap being read out.
      Speech.stop(),
    ]);
    if (over) return;
    released = new Promise((resolve) => {
      release = resolve;
    });
    listeners.push(
      microphone.addListener('start', () => {
        if (!over) onStart();
      }),
      microphone.addListener('result', ({ isFinal, results }) => {
        if (over) return;
        heard = hear(heard, results[0]?.transcript ?? '', isFinal);
        onWords(wordsOf(heard));
        waitForWords();
      }),
      microphone.addListener('error', ({ error }) => {
        problem = error in problems ? problems[error] : 'unavailable';
      }),
      microphone.addListener('end', () => {
        finish();
        letGo();
      }),
    );
    started = true;
    waitForWords();
    microphone.start({
      lang: pickLanguage(Intl.DateTimeFormat().resolvedOptions().locale, locales),
      continuous: true,
      interimResults: true,
      addsPunctuation: true,
      requiresOnDeviceRecognition: true,
      iosTaskHint: 'dictation',
      contextualStrings,
    });
  }
  begin().catch(() => {
    problem = 'unavailable';
    finish();
    if (started) letGo();
  });
  return mine;
}
