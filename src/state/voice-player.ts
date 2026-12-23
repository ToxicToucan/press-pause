import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

import { canReadAloud } from '@/domain/read-aloud';
import { downloadedVoice } from '@/domain/voice-packs';

import { makeSound, restVoice } from './voice-engine';
import { voiceFile } from './voice-files';

type Events = { onStart?: () => void; onDone?: () => void; onError?: () => void };
type Sound = { file: File };

/** Changes whenever the talking stops, so work for old lines is dropped. */
let round = 0;
let made = 0;
let playing: { player: AudioPlayer; file: File } | null = null;
/** The next line is made while this one plays, so there is no gap between them. */
let ahead: { key: string; sound: Promise<Sound | null> } | null = null;
/** From when a line is asked for until it was said. */
let isSaying = false;
let speed = 1;

/** Takes effect in the middle of a word. False when no downloaded voice is talking. */
export function changeDownloadedSpeed(times: number): boolean {
  speed = times;
  if (isSaying) playing?.player.setPlaybackRate(speed, 'high');
  return isSaying;
}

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

function end(old: typeof playing) {
  if (!old) return;
  old.player.pause();
  old.player.remove();
  drop(old.file);
}

function silence() {
  end(playing);
  playing = null;
}

export function stopDownloadedVoice(): void {
  round += 1;
  isSaying = false;
  silence();
  dropAhead();
}

/** Stops, and gives the memory back. */
export function putVoiceAway(): void {
  stopDownloadedVoice();
  void restVoice();
}

/** Seconds before the phone's voice steps in. A slow phone can need longer for a line than it takes to say. */
export const longestWait = (text: string) => 30 + text.length / 10;

export type DownloadedSpeaker = {
  /** False when the line has letters these voices can't read, so the phone's voice should. */
  canSay: (text: string) => boolean;
  say: (text: string, events: Events, next?: string) => void;
};

/** Null when the voice isn't a downloaded one, or isn't on the phone. */
export function downloadedSpeaker(voiceId: string | null): DownloadedSpeaker | null {
  const voice = downloadedVoice(voiceId);
  const path = voice && voiceFile(voice.packId);
  if (!voice || !path) return null;
  const { packId, speaker } = voice;

  const make = (text: string): Promise<Sound | null> => {
    const mine = round;
    return makeSound(
      { packId, path, speaker: speaker.id, speed: speaker.pace, text },
      () => mine === round,
    ).then(async (sound) => {
      if (!sound || mine !== round) return null;
      const file = new File(Paths.cache, `line-${++made}.wav`);
      if (file.exists) file.delete();
      await file.write(sound.wav);
      return { file };
    });
  };
  const keyOf = (text: string) => `${voiceId} ${text}`;

  return {
    canSay: canReadAloud,
    say: (text, { onStart, onDone, onError }, next) => {
      const mine = round;
      isSaying = true;
      const early = ahead?.key === keyOf(text) ? ahead.sound : null;
      if (early) ahead = null;
      else dropAhead();
      const tooLong = setTimeout(
        () => {
          if (mine !== round) return;
          console.warn('The downloaded voice took too long.');
          stopDownloadedVoice();
          onError?.();
        },
        longestWait(text) * 1000,
      );
      (early ?? make(text))
        .finally(() => clearTimeout(tooLong))
        .then(async (sound) => {
          if (!sound) return;
          if (mine !== round) return drop(sound.file);
          await setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: 'doNotMix',
          });
          if (mine !== round) return drop(sound.file);
          // The last line goes only once this one plays. With none left, iOS would end the sound, also for a locked phone.
          const before = playing;
          const player = createAudioPlayer({ uri: sound.file.uri }, { keepAudioSessionActive: true });
          playing = { player, file: sound.file };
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
          if (next && canReadAloud(next)) {
            const waiting = make(next);
            waiting.catch(() => undefined);
            ahead = { key: keyOf(next), sound: waiting };
          }
        })
        .catch((error: unknown) => {
          // Only a reason, never the line, because it is the player's own words.
          console.warn('The downloaded voice stopped:', error instanceof Error ? error.message : error);
          if (mine !== round) return;
          isSaying = false;
          onError?.();
        });
    },
  };
}
