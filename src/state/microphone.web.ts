/**
 * What the Windows app uses in place of microphone.ts. The page has the microphone, and the program types up what
 * it hears, in desktop/app/src/hearing.rs. No sound is saved or leaves the PC. Null in a browser.
 */

import { desktop } from '@/config/desktop';

import { hearingPack } from './hearing-pack';
import type { Microphone } from './microphone';

type Heard =
  | { is: 'words'; id: number; text: string; isFinal: boolean }
  | { is: 'end'; id: number; problem: string | null };
type Handler = (what?: unknown) => void;

/** What the program takes. */
const soundRate = 16_000;
/** Then the program gives the memory back. */
const restAfterMs = 120_000;

/** Runs beside the page, so a busy page loses no sound. It hands over a tenth of a second at a time. */
const listener = `registerProcessor('hand-over', class extends AudioWorkletProcessor {
  constructor() { super(); this.kept = new Float32Array(${soundRate / 10}); this.at = 0; }
  process([[sound]]) {
    for (const one of sound || []) {
      this.kept[this.at++] = one;
      if (this.at === this.kept.length) { this.port.postMessage(this.kept.slice()); this.at = 0; }
    }
    return true;
  }
});`;

/**
 * A microphone for the PC that answers just like the one of the phone. So the boxes that listen don't have
 * to know where they are. The words are worked out by the program on the PC, and no sound leaves it.
 */
function connect(program: NonNullable<typeof desktop>): Microphone {
  const handlers = new Map<string, Set<Handler>>();
  const tell = (name: string, what?: unknown) => [...(handlers.get(name) ?? [])].forEach((run) => run(what));
  /** Open from the moment it is allowed until the player is done. */
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let id: number | null = null;
  /** Changes with each start and end, so what an old one still does counts for nothing. */
  let turn = 0;
  let resting: ReturnType<typeof setTimeout> | undefined;

  // Lets go of the microphone, so Windows stops showing that it is in use.
  const close = () => {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    void context?.close();
    context = null;
  };
  // The listening is over, with or without a problem. The program is put to rest after a while, because it
  // takes a lot of memory.
  const end = (error?: string) => {
    turn += 1;
    id = null;
    close();
    if (error) tell('error', { error });
    tell('end');
    clearTimeout(resting);
    resting = setTimeout(() => void program.ask('hearing_rest'), restAfterMs);
  };
  // Words come back while the player is still talking. The last answer of a sentence is marked as final.
  program.hear<Heard>('heard', (news) => {
    if (news.id !== id) return;
    if (news.is === 'words') {
      if (news.text) tell('result', { isFinal: news.isFinal, results: [{ transcript: news.text }] });
      return;
    }
    if (news.problem) console.warn('Typing up speech:', news.problem);
    end(news.problem ? 'unavailable' : undefined);
  });

  // Starts the program, then hands it the sound in small pieces as it comes in.
  async function begin(names: string[]) {
    const mine = ++turn;
    clearTimeout(resting);
    const started = await program.ask<number>('hearing_start', { pack: hearingPack!.name, names });
    if (mine !== turn) return void program.ask('hearing_stop', { id: started, atOnce: true });
    id = started;
    const code = URL.createObjectURL(new Blob([listener], { type: 'text/javascript' }));
    const sound = new AudioContext({ sampleRate: soundRate });
    context = sound;
    await sound.audioWorklet.addModule(code).finally(() => URL.revokeObjectURL(code));
    if (mine !== turn || !stream) return;
    const worker = new AudioWorkletNode(sound, 'hand-over', { numberOfOutputs: 0 });
    // One after another, so no word overtakes the one before.
    let sent: Promise<unknown> = Promise.resolve();
    worker.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      const bytes = new Uint8Array(data.buffer);
      sent = sent.then(() => program.give('hearing_sound', String(started), bytes)).catch(() => undefined);
    };
    sound.createMediaStreamSource(stream).connect(worker);
    stop = () => {
      close();
      void sent.then(() => program.ask('hearing_stop', { id: started, atOnce: false }));
    };
    tell('start');
  }
  /** While it gets ready there is nothing to finish. */
  const notYet = () => end();
  let stop = notYet;

  return {
    supportsOnDeviceRecognition: () => hearingPack?.state().kind === 'ready',
    getSupportedLocales: async () => ({ locales: ['en-US'] }),
    setAudioSessionActiveIOS: () => undefined,
    requestMicrophonePermissionsAsync: async () => {
      close();
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (error) {
        // Without a microphone there is nothing to allow, and starting says so.
        return { granted: !(error instanceof DOMException && error.name === 'NotAllowedError') };
      }
      return { granted: true };
    },
    addListener: (name, heard) => {
      const all = handlers.get(name) ?? new Set();
      handlers.set(name, all.add(heard as Handler));
      return { remove: () => void all.delete(heard as Handler) };
    },
    start: ({ contextualStrings = [] }) => {
      stop = notYet;
      // Later, as on a phone, where the answers never come before this is over.
      if (!stream) return void setTimeout(() => end('no-microphone'));
      begin(contextualStrings).catch((error) => {
        console.warn('Starting to listen:', String(error));
        end('unavailable');
      });
    },
    stop: () => stop(),
    abort: () => {
      if (id !== null) void program.ask('hearing_stop', { id, atOnce: true });
      end();
    },
  };
}

export const microphone = desktop ? connect(desktop) : null;
