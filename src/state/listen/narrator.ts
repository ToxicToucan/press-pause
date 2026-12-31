/**
 * Reads a list of lines aloud, with a downloaded voice or the phone's own. It keeps track of the
 * line it is on, and of pausing and jumping.
 */

import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isDesktop } from '@/config/desktop';
import { isAndroid } from '@/config/phone';
import type { Statement } from '@/domain/listen/narration';
import { jump, letterSeconds, skipSeconds, usualLetterSeconds, wordStart } from '@/domain/listen/skip';
import {
  androidVoices,
  toSpeech,
  usualLanguage,
  voiceSpeeds,
  type PhoneVoice,
  type VoiceChoice,
  type VoiceSpeed,
} from '@/domain/listen/voice';
import { whenPutAway } from '@/state/when-put-away';
import { hushSounds } from '@/state/sounds';
import { withTimeout } from '@/state/with-timeout';

import { listenControls, lockScreenTitles, type ListenCommand, type LockScreenTitle } from './lock-screen';
import {
  changeDownloadedSpeed,
  downloadedPlace,
  downloadedSpeaker,
  hushDownloadedVoice,
  longestWait,
  putVoiceAway,
  stopDownloadedVoice,
} from './voice-player';

type NarratorState = 'idle' | 'playing' | 'paused' | 'finished' | 'unavailable';

/** Some voices of a browser send the text away to be read. An iPhone has none of those, and says nothing about it. */
const isOnDevice = (voice: Speech.Voice) => (voice as { localService?: boolean }).localService !== false;

/** Voices live on the phone, so nothing is sent anywhere. */
const phoneVoices = async (): Promise<PhoneVoice[]> => {
  const voices = (await Speech.getAvailableVoicesAsync())
    .filter(isOnDevice)
    .map(({ identifier, name, language, quality }) => ({
      id: identifier,
      name,
      language,
      // expo-speech calls Premium voices ordinary ones, but their names give them away.
      better: quality === Speech.VoiceQuality.Enhanced || identifier.startsWith('com.apple.voice.premium'),
    }));
  return isAndroid ? androidVoices(voices) : voices;
};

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
type Speaker = {
  /** `next` lets a downloaded voice get ready for it. `from` is how many seconds of the text to leave out. */
  say: (text: string, events?: Events, next?: string, from?: number) => void;
  /** Seconds at normal speed. A guess for the phone's voice, and for what a downloaded one hasn't made yet. */
  lengthOf: (text: string) => number;
};

/** The one in use. It can change while a line is read. */
let speedNow: VoiceSpeed = 'normal';

/** Stopping a voice that never spoke could wake it up for nothing. See `speaker`. */
let phoneSpoke = false;

/** The letter the phone's voice is at. Null while a downloaded voice talks. */
let phoneAt: number | null = null;
/** The phone's voice gives no sound to measure, so its letters stand for seconds. It learns while it talks. */
let phoneLetter = usualLetterSeconds;
/** Goes up with each line, so a late word of an old one doesn't count. */
let phoneLine = 0;

/** Seconds into the line that is being said. */
const placeNow = () => (phoneAt === null ? downloadedPlace() : phoneAt * phoneLetter);

/** Talks from the start of the word that comes after so many seconds, and keeps track of where it is. */
function sayOnPhone(words: string, options: Speech.SpeechOptions, events: Events, seconds: number) {
  const start = seconds > 0 ? wordStart(words, Math.round(seconds / phoneLetter)) : 0;
  let first: { letter: number; time: number } | null = null;
  phoneSpoke = true;
  phoneAt = start;
  const mine = ++phoneLine;
  Speech.speak(words.slice(start), {
    ...options,
    ...events,
    // Only Apple's rate isn't a plain multiple.
    rate: isDesktop || isAndroid ? voiceSpeeds[speedNow].times : voiceSpeeds[speedNow].phoneRate,
    onBoundary: ({ charIndex }: { charIndex: number }) => {
      if (mine !== phoneLine) return;
      phoneAt = start + charIndex;
      const now = { letter: phoneAt, time: Date.now() };
      first ??= now;
      phoneLetter = letterSeconds(phoneLetter, first, now, voiceSpeeds[speedNow].times);
    },
  });
}

/** A way to say things as the player likes it. Null when the phone has no voice. */
async function speaker({ voiceId, speed, sayAs }: VoiceChoice): Promise<Speaker | null> {
  speedNow = speed;
  changeDownloadedSpeed(voiceSpeeds[speed].times);
  const downloaded = downloadedSpeaker(voiceId);
  // iOS can take very long to list its voices, and Expo does nothing else meanwhile, not even read
  // a file. So a downloaded voice never waits for the list.
  // When the list is late, the phone picks the voice. A PC has its list at once, and always needs it.
  const voices =
    downloaded && !isDesktop
      ? null
      : await withTimeout(10, 'The list of voices', phoneVoices()).catch(() => null);
  // Left to choose, a PC may take one that sends the text away.
  const isSilent = voices?.length === 0 || (isDesktop && !voices);
  if (isSilent && !downloaded) return null;
  // One that was removed from the phone would fail, so the phone picks another.
  const voice =
    voices?.find(({ id }) => id === voiceId) ??
    // Android would pick one for the phone's own language, and maybe one that uses the internet.
    (isDesktop || isAndroid ? voices?.find(({ language }) => language === usualLanguage) : undefined) ??
    (isDesktop ? voices?.[0] : undefined);
  const options = { language: voice?.language ?? usualLanguage, voice: voice?.id };
  return {
    say: (text, events = {}, next, from = 0) => {
      const words = toSpeech(text, sayAs);
      // The phone's voice steps in for other alphabets, and when the downloaded one fails.
      const onPhone = () => (isSilent ? events.onError?.() : sayOnPhone(words, options, events, from));
      if (!downloaded?.canSay(words)) return onPhone();
      phoneAt = null;
      downloaded.say(words, { ...events, onError: onPhone }, next && toSpeech(next, sayAs), from);
    },
    lengthOf: (text) => {
      const words = toSpeech(text, sayAs);
      return downloaded?.canSay(words) ? downloaded.lengthOf(words) : words.length * phoneLetter;
    },
  };
}

/** Quiet. With `isJump` the voice goes on somewhere else at once, so what it is making may still be needed. */
async function hush(isJump = false) {
  if (isJump) hushDownloadedVoice();
  else stopDownloadedVoice();
  if (phoneSpoke) await withTimeout(5, 'Stopping the voice', Speech.stop()).catch(() => undefined);
}

/** Quiet, and off the lock screen. */
async function end() {
  await hush();
  await listenControls?.stopped().catch(() => undefined);
}

/** The newest one wins, however fast voices are tapped. */
let latest = 0;

/**
 * Says something short, such as an example of a voice. When another one is asked for before this one is
 * ready, only the newest is heard.
 */
export async function sayOnce(text: string, choice: VoiceChoice): Promise<void> {
  const mine = ++latest;
  await hush();
  const voice = await speaker(choice);
  if (mine === latest) voice?.say(text);
}

export function stopTalking() {
  latest += 1;
  putVoiceAway();
  if (phoneSpoke) void Speech.stop();
}

/** Longer than a downloaded voice gets before the phone's voice steps in. See voice-player.ts. */
const patience = (text: string) => (2 * longestWait(text) + 5) * 1000;

/**
 * Where it is: the line, and the seconds into it as it was started or paused. `goesOnAt` is where it starts
 * again after a pause.
 */
const atStart = { index: 0, seconds: 0, goesOnAt: 0, isOn: false, isPlaying: false, isTalking: false };

/** Before the voice begins, it is where it was asked to start, so quick taps add up. */
const secondsIn = ({ isTalking, seconds }: typeof atStart) => (isTalking ? placeNow() : seconds);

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
  const now = useRef(atStart);
  /** Kept for jumps, so they don't wait for the list of voices again. */
  const voice = useRef<Speaker | null>(null);
  // Each start gets a number, so a late answer from an old one is ignored.
  const run = useRef(0);
  const words = statements.map(({ id, text }) => `${id} ${text}`).join('\n');

  const stop = useCallback(() => {
    run.current += 1;
    now.current = atStart;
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
      now.current = atStart;
      void end();
    },
    [words],
  );
  useEffect(() => putVoiceAway, []);

  /** `seconds` is how far into that line it starts. */
  const speak = async (from: number, { speed = choice?.speed, seconds = 0, isJump = false } = {}) => {
    if (!choice || !speed) return;
    const mine = ++run.current;
    const isCurrent = () => run.current === mine;
    setState('playing');
    setPreparing(true);
    setIndex(from);
    now.current = { ...atStart, index: from, isOn: true, isPlaying: true, seconds };
    const finish = (next: 'finished' | 'unavailable') => {
      if (!isCurrent()) return;
      now.current = atStart;
      setState(next);
      void end();
    };
    const fail = () => finish('unavailable');
    /** Says one line and then the next, until none is left. */
    const say = (at: number, speech: Speaker, skipped = 0) => {
      if (!isCurrent()) return;
      if (at >= statements.length) {
        finish('finished');
        setIndex(0);
        return;
      }
      setIndex(at);
      now.current = { ...now.current, index: at, isTalking: false, seconds: skipped };
      // Better to say that nothing comes than to get ready forever.
      const tooLong = setTimeout(fail, patience(statements[at].text));
      speech.say(
        statements[at].text,
        {
          onStart: () => {
            clearTimeout(tooLong);
            if (!isCurrent()) return;
            now.current.isTalking = true;
            setPreparing(false);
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
        skipped,
      );
    };
    try {
      await hush(isJump);
      const speech = (isJump && voice.current) || (await speaker({ ...choice, speed }));
      if (!speech) return fail();
      if (!isCurrent()) return;
      voice.current = speech;
      // Without the lock screen it still reads, as long as the app is open.
      if (listenControls) {
        await withTimeout(5, 'The lock screen', listenControls.playing(title)).catch(() => undefined);
      }
      say(from, speech, seconds);
    } catch {
      fail();
    }
  };

  const pause = useCallback(() => {
    setState((before) => (before === 'playing' ? 'paused' : before));
    const seconds = secondsIn(now.current);
    now.current = { ...now.current, isPlaying: false, isTalking: false, seconds, goesOnAt: 0 };
    // Going on starts the sentence again, so there is nothing to keep. iOS would go on by itself after a call
    // if the sentence were only paused.
    run.current += 1;
    void hush();
    void listenControls?.paused(title).catch(() => undefined);
  }, [title]);

  /** By this many seconds. While it is paused it stays paused, and goes on from there. */
  const skip = (by: number) => {
    const { index: line, isOn, isPlaying } = now.current;
    if (!isOn) return;
    const lengthOf = (at: number) =>
      voice.current?.lengthOf(statements[at].text) ?? statements[at].text.length * usualLetterSeconds;
    const to = jump({ index: line, seconds: secondsIn(now.current) }, by, lengthOf, statements.length);
    if (!to) {
      stop();
      setState('finished');
    } else if (isPlaying) {
      void speak(to.index, { seconds: to.seconds, isJump: true, speed: speedNow });
    } else {
      now.current = { ...now.current, ...to, goesOnAt: to.seconds };
      setIndex(to.index);
    }
  };
  /**
   * From the start of the sentence it stopped in, which is easier to follow than half of it, or from where a
   * jump went meanwhile.
   */
  const resume = () => void speak(now.current.index, { seconds: now.current.goesOnAt });

  /** Keeps its place. The phone's own voice can only change by saying the line again. */
  const changeSpeed = (speed: VoiceSpeed) => {
    speedNow = speed;
    const isDone = changeDownloadedSpeed(voiceSpeeds[speed].times);
    if (now.current.isPlaying && !isDone) void speak(now.current.index, { speed });
  };

  const obey = (command: ListenCommand) => {
    if (command === 'forward') skip(skipSeconds);
    else if (command === 'back') skip(-skipSeconds);
    else if (command === 'pause' || (command === 'toggle' && now.current.isPlaying)) pause();
    else if (!now.current.isPlaying) resume();
  };
  const latestObey = useRef(obey);
  useEffect(() => {
    latestObey.current = obey;
  });
  useEffect(() => {
    const listener = listenControls?.addListener('onCommand', ({ command }) => latestObey.current(command));
    return () => listener?.remove();
  }, []);

  useEffect(() => {
    if (state === 'playing') return hushSounds();
  }, [state]);
  // Without the lock screen, iOS cuts the voice off when the app goes to the background, so the page says paused.
  useEffect(() => {
    if (listenControls) return;
    return whenPutAway(() => {
      pause();
      putVoiceAway();
    });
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
    resume,
    back: () => skip(-skipSeconds),
    forward: () => skip(skipSeconds),
    changeSpeed,
    stop,
  };
}
