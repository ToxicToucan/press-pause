import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import { canReadAloud } from '@/domain/read-aloud';
import { downloadedVoice, type PackId } from '@/domain/voice-packs';

import { makeSound, restVoice } from './voice-engine';
import { voiceFile } from './voice-files';

type Events = { onStart?: () => void; onDone?: () => void; onError?: () => void };
type Sound = { file: File; plays: number };

/** Changes whenever the talking stops, so work for old lines is dropped. */
let round = 0;
let made = 0;
let playing: { player: AudioPlayer; file: File } | null = null;
/** The next line is made while this one plays, so there is no gap between them. */
let ahead: { key: string; sound: Promise<Sound | null> } | null = null;

/** How long the last line took on this phone, in seconds, and how long it plays. */
export type Pace = { packId: PackId; took: number; plays: number };
let lastPace: Pace | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Null until a downloaded voice has said something since the app opened. */
export const usePace = () => useSyncExternalStore(subscribe, () => lastPace);

const drop = (file: File) => {
  try {
    if (file.exists) file.delete();
  } catch {
    // It is in the cache, so iOS clears it.
  }
};

function dropAhead() {
  void ahead?.sound.then(
    (sound) => sound && drop(sound.file),
    () => undefined,
  );
  ahead = null;
}

function silence() {
  const old = playing;
  playing = null;
  if (!old) return;
  old.player.pause();
  old.player.remove();
  drop(old.file);
}

export function stopDownloadedVoice(): void {
  round += 1;
  silence();
  dropAhead();
}

/** Stops, and gives the memory back. */
export function putVoiceAway(): void {
  stopDownloadedVoice();
  void restVoice();
}

export type DownloadedSpeaker = {
  /** False when the line has letters these voices can't read, so the phone's voice should. */
  canSay: (text: string) => boolean;
  say: (text: string, events: Events, next?: string) => void;
};

/** Null when the voice isn't a downloaded one, or isn't on the phone. */
export function downloadedSpeaker(voiceId: string | null, rate: number): DownloadedSpeaker | null {
  const voice = downloadedVoice(voiceId);
  const path = voice && voiceFile(voice.packId);
  if (!voice || !path) return null;
  const { packId, speaker } = voice;

  const make = (text: string): Promise<Sound | null> => {
    const mine = round;
    return makeSound(
      { packId, path, speaker: speaker.id, speed: rate * speaker.pace, text },
      () => mine === round,
    ).then(async (sound) => {
      if (!sound || mine !== round) return null;
      const file = new File(Paths.cache, `line-${++made}.wav`);
      if (file.exists) file.delete();
      await file.write(sound.wav);
      return { file, plays: sound.seconds };
    });
  };
  const keyOf = (text: string) => `${voiceId} ${rate} ${text}`;

  return {
    canSay: canReadAloud,
    say: (text, { onStart, onDone, onError }, next) => {
      silence();
      const mine = round;
      const begun = Date.now();
      const early = ahead?.key === keyOf(text) ? ahead.sound : null;
      if (early) ahead = null;
      else dropAhead();
      (early ?? make(text))
        .then(async (sound) => {
          if (!sound) return;
          if (mine !== round) return drop(sound.file);
          if (!early) {
            lastPace = { packId, took: (Date.now() - begun) / 1000, plays: sound.plays };
            listeners.forEach((listener) => listener());
          }
          await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'doNotMix' });
          if (mine !== round) return drop(sound.file);
          const player = createAudioPlayer({ uri: sound.file.uri });
          playing = { player, file: sound.file };
          player.addListener('playbackStatusUpdate', ({ didJustFinish }) => {
            if (!didJustFinish || playing?.player !== player) return;
            silence();
            onDone?.();
          });
          player.play();
          onStart?.();
          if (next && canReadAloud(next)) {
            const waiting = make(next);
            waiting.catch(() => undefined);
            ahead = { key: keyOf(next), sound: waiting };
          }
        })
        .catch(() => {
          if (mine === round) onError?.();
        });
    },
  };
}
