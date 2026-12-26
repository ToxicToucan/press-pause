import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { Statement } from '@/domain/narration';
import {
  toSpeech,
  usualLanguage,
  voiceSpeeds,
  type PhoneVoice,
  type VoiceChoice,
  type VoiceSpeed,
} from '@/domain/voice';

import { listenControls, lockScreenTitles, type ListenCommand, type LockScreenTitle } from './lock-screen';
import {
  changeDownloadedSpeed,
  downloadedSpeaker,
  longestWait,
  putVoiceAway,
  stopDownloadedVoice,
} from './voice-player';
import { within } from './within';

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

type Events = { onStart?: () => void; onDone?: () => void; onError?: () => void };
/** The next text lets a downloaded voice get ready for it. */
type Say = (text: string, events?: Events, next?: string) => void;

/** The one in use. It can change while a line is read. */
let speedNow: VoiceSpeed = 'normal';

/** Stopping a voice that never spoke could wake it up for nothing. See `speaker`. */
let phoneSpoke = false;

/** A way to say things as the player likes it. Null when the phone has no voice. */
async function speaker({ voiceId, speed, sayAs }: VoiceChoice): Promise<Say | null> {
  speedNow = speed;
  changeDownloadedSpeed(voiceSpeeds[speed].times);
  const downloaded = downloadedSpeaker(voiceId);
  // iOS can take very long to list its voices, and Expo does nothing else meanwhile, not even read
  // a file. So a downloaded voice never waits for the list.
  // When the list is late, the phone picks the voice.
  const voices = downloaded ? null : await within(10, 'The list of voices', phoneVoices()).catch(() => null);
  if (voices?.length === 0) return null;
  // One that was removed from the phone would fail, so the phone picks another.
  const voice = voices?.find(({ id }) => id === voiceId);
  const options = { language: voice?.language ?? usualLanguage, voice: voice?.id };
  return (text, events, next) => {
    const words = toSpeech(text, sayAs);
    // The phone's voice steps in for other alphabets, and when the downloaded one fails.
    const usePhone = () => {
      phoneSpoke = true;
      Speech.speak(words, { ...options, ...events, rate: voiceSpeeds[speedNow].phoneRate });
    };
    if (!downloaded?.canSay(words)) return usePhone();
    downloaded.say(words, { ...events, onError: usePhone }, next && toSpeech(next, sayAs));
  };
}

async function hush() {
  stopDownloadedVoice();
  if (phoneSpoke) await within(5, 'Stopping the voice', Speech.stop()).catch(() => undefined);
}

/** Quiet, and off the lock screen. */
async function end() {
  await hush();
  await listenControls?.stopped().catch(() => undefined);
}

/** The newest one wins, however fast voices are tapped. */
let latest = 0;

export async function sayOnce(text: string, choice: VoiceChoice): Promise<void> {
  const mine = ++latest;
  await hush();
  const say = await speaker(choice);
  if (mine === latest) say?.(text);
}

export function stopTalking() {
  latest += 1;
  putVoiceAway();
  if (phoneSpoke) void Speech.stop();
}

/** Longer than a downloaded voice gets before the phone's voice steps in. See voice-player.ts. */
const patience = (text: string) => (2 * longestWait(text) + 5) * 1000;

/**
 * Reads statements aloud one after another. Changing them, such as by an edit or by hiding
 * something, stops the voice, so it never goes on with old words. So does leaving the page.
 */
export function useNarrator(
  statements: Statement[],
  choice: VoiceChoice | undefined,
  title: LockScreenTitle = lockScreenTitles.recap,
) {
  const [state, setState] = useState<NarratorState>('idle');
  const [index, setIndex] = useState(0);
  const [isPreparing, setPreparing] = useState(false);
  /** The same as the state, for the lock screen, which can ask while the page isn't drawn. */
  const now = useRef({ index: 0, isPlaying: false });
  // Each start gets a number, so a late answer from an old one is ignored.
  const run = useRef(0);
  const words = statements.map(({ id, text }) => `${id} ${text}`).join('\n');

  const stop = useCallback(() => {
    run.current += 1;
    now.current = { index: 0, isPlaying: false };
    setState((before) => (before === 'unavailable' ? before : 'idle'));
    setIndex(0);
    void end();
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
      now.current = { index: 0, isPlaying: false };
      void end();
    },
    [words],
  );
  useEffect(() => putVoiceAway, []);

  const speak = async (from: number, speed = choice?.speed) => {
    if (!choice || !speed) return;
    const mine = ++run.current;
    const isCurrent = () => run.current === mine;
    setState('playing');
    setPreparing(true);
    setIndex(from);
    now.current = { index: from, isPlaying: true };
    const finish = (next: 'finished' | 'unavailable') => {
      if (!isCurrent()) return;
      now.current.isPlaying = false;
      setState(next);
      void end();
    };
    const fail = () => finish('unavailable');
    const say = (at: number, speech: Say) => {
      if (!isCurrent()) return;
      if (at >= statements.length) {
        finish('finished');
        setIndex(0);
        return;
      }
      setIndex(at);
      now.current.index = at;
      // Better to say that nothing comes than to get ready forever.
      const tooLong = setTimeout(fail, patience(statements[at].text));
      speech(
        statements[at].text,
        {
          onStart: () => {
            clearTimeout(tooLong);
            if (isCurrent()) setPreparing(false);
          },
          onDone: () => {
            clearTimeout(tooLong);
            say(at + 1, speech);
          },
          onError: () => {
            clearTimeout(tooLong);
            fail();
          },
        },
        statements[at + 1]?.text,
      );
    };
    try {
      await hush();
      const speech = await speaker({ ...choice, speed });
      if (!speech) return fail();
      if (!isCurrent()) return;
      // Without the lock screen it still reads, as long as the app is open.
      if (listenControls) {
        await within(5, 'The lock screen', listenControls.playing(title)).catch(() => undefined);
      }
      say(from, speech);
    } catch {
      fail();
    }
  };

  const pause = useCallback(() => {
    setState((before) => (before === 'playing' ? 'paused' : before));
    now.current.isPlaying = false;
    // Going on starts the sentence again, so there is nothing to keep. iOS would go on by itself after a call
    // if the sentence were only paused.
    run.current += 1;
    void hush();
    void listenControls?.paused(title).catch(() => undefined);
  }, [title]);

  /** By this many lines, from the one it is on. */
  const skip = (by: number) => {
    const to = Math.max(0, now.current.index + by);
    if (to < statements.length) void speak(to);
  };

  /** Keeps its place. The phone's own voice can only change by saying the line again. */
  const changeSpeed = (speed: VoiceSpeed) => {
    speedNow = speed;
    const isDone = changeDownloadedSpeed(voiceSpeeds[speed].times);
    if (now.current.isPlaying && !isDone) void speak(now.current.index, speed);
  };

  const obey = (command: ListenCommand) => {
    if (command === 'next') skip(1);
    else if (command === 'previous') skip(-1);
    else if (command === 'pause' || (command === 'toggle' && now.current.isPlaying)) pause();
    else if (!now.current.isPlaying) void speak(now.current.index);
  };
  const latestObey = useRef(obey);
  useEffect(() => {
    latestObey.current = obey;
  });
  useEffect(() => {
    const listener = listenControls?.addListener('onCommand', ({ command }) => latestObey.current(command));
    return () => listener?.remove();
  }, []);

  // Without the lock screen, iOS cuts the voice off when the app goes to the background, so the page says paused.
  useEffect(() => {
    if (listenControls) return;
    const listener = AppState.addEventListener('change', (next) => {
      if (next !== 'background') return;
      pause();
      putVoiceAway();
    });
    return () => listener.remove();
  }, [pause]);

  return {
    state,
    /** True while a voice gets ready to talk, which can take a moment the first time. */
    isPreparing: state === 'playing' && isPreparing,
    index,
    play: () => void speak(0),
    /** From this one on. */
    playFrom: (at: number) => void speak(at),
    pause,
    /** From the start of the sentence it stopped in, which is easier to follow than half of it. */
    resume: () => void speak(index),
    next: index + 1 < statements.length ? () => skip(1) : undefined,
    previous: () => skip(-1),
    changeSpeed,
    stop,
  };
}
