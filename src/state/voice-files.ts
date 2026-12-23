import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import { packIds, voicePacks, type PackId } from '@/domain/voice-packs';

import { canSpeak, openWords } from './voice-engine';

/** Whether this copy of the app can use downloaded voices. Expo Go and the browser can't. */
export const canDownloadVoices = canSpeak;

export type PackState =
  | { kind: 'absent' }
  | { kind: 'loading'; fraction: number }
  | { kind: 'failed' }
  | { kind: 'ready' };

/**
 * The cache folder stays out of iCloud backups. iOS may empty it when the phone is nearly full.
 * Then Listen goes back to the phone's voice, and the voice can be downloaded again.
 */
const folder = () => new Directory(Paths.cache, 'voices');
const fileOf = (id: PackId) => new File(folder(), `${id}-${voicePacks[id].sha256.slice(0, 8)}.onnx`);

const states = new Map<PackId, PackState>();
const stops = new Map<PackId, AbortController>();
const listeners = new Set<() => void>();

function setState(id: PackId, state: PackState) {
  states.set(id, state);
  listeners.forEach((listener) => listener());
}

function stateOf(id: PackId): PackState {
  const known = states.get(id);
  if (known) return known;
  const file = canDownloadVoices ? fileOf(id) : null;
  const state: PackState = { kind: file?.exists && file.size === voicePacks[id].bytes ? 'ready' : 'absent' };
  states.set(id, state);
  return state;
}

/** Where the voice is, or null when it isn't on the phone, also if iOS removed it a moment ago. */
export function voiceFile(id: PackId): string | null {
  if (!canDownloadVoices || stateOf(id).kind !== 'ready') return null;
  const file = fileOf(id);
  if (file.exists) return file.uri;
  setState(id, { kind: 'absent' });
  return null;
}

/** True once the voice is there. False when it was stopped or something went wrong. */
export async function downloadVoice(id: PackId): Promise<boolean> {
  const now = stateOf(id);
  if (now.kind === 'ready') return true;
  if (now.kind === 'loading') return false;
  const { url, bytes, sha256 } = voicePacks[id];
  const stop = new AbortController();
  stops.set(id, stop);
  setState(id, { kind: 'loading', fraction: 0 });
  openWords();
  // Under another name until it is known to be whole, so half a voice is never used.
  const part = new File(folder(), `${id}.part`);
  try {
    folder().create({ intermediates: true, idempotent: true });
    if (part.exists) part.delete();
    let shown = 0;
    await File.downloadFileAsync(url, part, {
      signal: stop.signal,
      onProgress: ({ bytesWritten }) => {
        const fraction = Math.min(1, bytesWritten / bytes);
        if (fraction - shown < 0.01 || stop.signal.aborted) return;
        shown = fraction;
        setState(id, { kind: 'loading', fraction });
      },
    });
    if (stop.signal.aborted) throw new Error('Stopped');
    if ((await part.digest('SHA-256')).toLowerCase() !== sha256)
      throw new Error('The voice did not arrive whole.');
    const file = fileOf(id);
    if (file.exists) file.delete();
    part.move(file);
    setState(id, { kind: 'ready' });
    return true;
  } catch {
    try {
      if (part.exists) part.delete();
    } catch {
      // What is left is in the cache, so iOS clears it.
    }
    setState(id, { kind: stop.signal.aborted ? 'absent' : 'failed' });
    return false;
  } finally {
    stops.delete(id);
  }
}

export const stopDownload = (id: PackId) => stops.get(id)?.abort();

export function removeVoice(id: PackId): void {
  const file = fileOf(id);
  if (file.exists) file.delete();
  setState(id, { kind: 'absent' });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const usePackState = (id: PackId) => useSyncExternalStore(subscribe, () => stateOf(id));

const readyPacks = () => packIds.filter((id) => stateOf(id).kind === 'ready').join();
/** The voices that are on the phone. */
export const useReadyPacks = () => {
  const ready = useSyncExternalStore(subscribe, readyPacks);
  return packIds.filter((id) => ready.split(',').includes(id));
};
