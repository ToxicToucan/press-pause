/** Plays what a downloaded voice says, and makes the next line while the last one plays. */

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { canReadAloud } from '@/domain/listen/read-aloud';
import { usualLetterSeconds } from '@/domain/listen/skip';
import { startOfWord, wordNow, type WordTime } from '@/domain/listen/word-times';
import { downloadedVoice } from '@/domain/listen/voice-packs';
import { cutWav } from '@/domain/basics/wav';

import { writeLine, type LineFile } from './line-files';
import { makeSound, restVoice, type LineSound } from './voice-engine';
import { voiceFile } from './voice-files';

type Events = { onStart?: () => void; onDone?: () => void; onError?: () => void };
/** The file is written before the line is needed, so there is no gap. It goes once it was played. */
type Sound = LineSound & { file: LineFile | null };
/** A line that is being made. Not wanted any more, it ends as soon as it can, with null. */
type Job = { isWanted: boolean; sound: Promise<Sound | null> };

/** Changes with everything that is said and with every stop, so an old line never starts talking. */
let turn = 0;
let playing: { player: AudioPlayer; file: LineFile; from: number; times: WordTime[]; turn: number } | null =
  null;
/** The next line is made while this one plays, so there is no gap between them. */
const jobs = new Map<string, Job>();
/** What was made lately, the newest last. Going back a few seconds would have to wait for it otherwise. */
const kept = new Map<string, Sound>();
/** About 6 MB of memory. */
const keptSeconds = 120;
/** From when a line is asked for until it was said. */
let isSaying = false;
let speed = 1;

/** Takes effect in the middle of a word. False when no downloaded voice is talking. */
export function changeDownloadedSpeed(times: number): boolean {
  speed = times;
  if (isSaying) playing?.player.setPlaybackRate(speed, 'high');
  return isSaying;
}

/** Seconds into the line that is being said. */
export const downloadedPlace = (): number => (playing ? playing.from + (playing.player.currentTime || 0) : 0);

/**
 * Which word of its text the voice is at. Null while nothing plays, and for a voice that can't tell. The line
 * before stays in `playing` until the next one is ready, and its words say nothing about that one.
 */
export const downloadedWord = (): number | null =>
  playing && isSaying && playing.turn === turn ? wordNow(playing.times, downloadedPlace()) : null;

/** Where to go on so that the word it is at is heard whole. */
export const downloadedWordStart = (): number =>
  playing && playing.times.length > 0 ? startOfWord(playing.times, downloadedPlace()) : downloadedPlace();

/**
 * Keeps a line that was made, so going back a line is quick. The oldest go when there are too many seconds
 * of sound.
 */
function keep(key: string, sound: Sound) {
  kept.delete(key);
  kept.set(key, sound);
  let seconds = [...kept.values()].reduce((sum, one) => sum + one.seconds, 0);
  for (const [old, { seconds: length, file }] of kept) {
    // The line that plays and the next one stay, however long they are.
    if (seconds <= keptSeconds || kept.size <= 2) break;
    seconds -= length;
    kept.delete(old);
    file?.drop();
  }
}

/** Stops making lines that aren't needed any more, such as after a jump to another page. */
function callOff(isNeeded: (key: string) => boolean = () => false) {
  for (const [key, job] of jobs) {
    if (isNeeded(key)) continue;
    job.isWanted = false;
    jobs.delete(key);
  }
}

/** Stops a line and gives back everything it held. */
function end(old: typeof playing) {
  if (!old) return;
  old.player.pause();
  old.player.remove();
  old.file.drop();
}

/** Quiet at once. What is being made goes on, for a jump that needs it a moment later. */
export function hushDownloadedVoice(): void {
  turn += 1;
  isSaying = false;
  end(playing);
  playing = null;
}

export function stopDownloadedVoice(): void {
  hushDownloadedVoice();
  callOff();
}

/** Stops, and gives the memory back. */
export function putVoiceAway(): void {
  stopDownloadedVoice();
  for (const { file } of kept.values()) file?.drop();
  kept.clear();
  void restVoice();
}

/** Seconds before the phone's voice steps in. A slow phone can need longer for a line than it takes to say. */
export const longestWait = (text: string) => 30 + text.length / 10;

type DownloadedSpeaker = {
  /** False when the line has letters these voices can't read, so the phone's voice should. */
  canSay: (text: string) => boolean;
  /** `from` is how many seconds of it to leave out. */
  say: (text: string, events: Events, next?: string, from?: number) => void;
  /** In seconds. A guess until the line was made. */
  lengthOf: (text: string) => number;
};

/** Null when the voice isn't a downloaded one, or isn't on the phone. */
export function downloadedSpeaker(voiceId: string | null): DownloadedSpeaker | null {
  const voice = downloadedVoice(voiceId);
  const path = voice && voiceFile(voice.packId);
  if (!voice || !path) return null;
  const { packId, speaker } = voice;
  const keyOf = (text: string) => `${voiceId} ${text}`;

  /** The sound of a text: one that is kept, one being made, or a new one. */
  const make = (text: string): Promise<Sound | null> => {
    const key = keyOf(text);
    const old = kept.get(key);
    if (old) return Promise.resolve(old);
    const begun = jobs.get(key);
    if (begun) return begun.sound;
    const job: Job = { isWanted: true, sound: Promise.resolve(null) };
    job.sound = makeSound({ packId, path, speaker: speaker.id, text }, () => job.isWanted)
      .then(async (answer) => {
        if (!answer || !job.isWanted) return null;
        const sound = { ...answer, file: await writeLine(answer.wav) };
        if (!job.isWanted) {
          sound.file.drop();
          return null;
        }
        keep(key, sound);
        return sound;
      })
      .finally(() => {
        if (jobs.get(key) === job) jobs.delete(key);
      });
    jobs.set(key, job);
    return job.sound;
  };

  return {
    canSay: canReadAloud,
    lengthOf: (text) => kept.get(keyOf(text))?.seconds ?? text.length * usualLetterSeconds,
    say: (text, { onStart, onDone, onError }, next, from = 0) => {
      const mine = ++turn;
      isSaying = true;
      callOff((key) => key === keyOf(text));
      const tooLong = setTimeout(
        () => {
          if (mine !== turn) return;
          console.warn('The downloaded voice took too long.');
          stopDownloadedVoice();
          onError?.();
        },
        longestWait(text) * 1000,
      );
      make(text)
        .finally(() => clearTimeout(tooLong))
        .then(async (sound) => {
          if (!sound || mine !== turn) return;
          // It stays the newest, so the lines around the one that plays are the ones that are kept.
          keep(keyOf(text), sound);
          await setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: 'doNotMix',
          });
          const whole = from > 0 ? null : sound.file;
          const file = whole ?? (await writeLine(from > 0 ? cutWav(sound.wav, from) : sound.wav));
          if (whole) sound.file = null;
          if (mine !== turn) return file.drop();
          // The last line goes only once this one plays. With none left, iOS would end the sound, also for a locked phone.
          const before = playing;
          const player = createAudioPlayer({ uri: file.uri }, { keepAudioSessionActive: true });
          playing = { player, file, from: Math.min(from, sound.seconds), times: sound.times, turn: mine };
          let done = false;
          player.addListener('playbackStatusUpdate', ({ didJustFinish }) => {
            if (!didJustFinish || done || playing?.player !== player) return;
            done = true;
            isSaying = false;
            onDone?.();
          });
          player.setPlaybackRate(speed, 'high');
          player.play();
          end(before);
          onStart?.();
          // What went wrong with it is said when it is its turn.
          if (next && canReadAloud(next)) make(next).catch(() => undefined);
        })
        .catch((error: unknown) => {
          // Only a reason, never the line, because it is the player's own words.
          console.warn('The downloaded voice stopped:', error instanceof Error ? error.message : error);
          if (mine !== turn) return;
          isSaying = false;
          onError?.();
        });
    },
  };
}
