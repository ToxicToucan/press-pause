import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import { downloadedVoice, packIds, voicePacks, type PackId } from '@/domain/voice-packs';

import { phonon } from './phonon';
import { canSpeak, openWords } from './voice-engine';

const canRun = (id: PackId) => (id === 'phonon' ? phonon !== null : canSpeak);
/** The voices a player can get here. Expo Go and the browser have none. */
export const offeredPacks = packIds.filter((id) => canRun(id) && !voicePacks[id].retired);
export const canDownloadVoices = offeredPacks.length > 0;

export type PackState =
  | { kind: 'absent' }
  | { kind: 'loading'; fraction: number }
  /** It has arrived, and the phone gets it ready to use. */
  | { kind: 'preparing' }
  | { kind: 'failed' }
  | { kind: 'ready' };

/**
 * The cache folder stays out of iCloud backups. iOS may empty it when the phone is nearly full.
 * Then Listen goes back to the phone's voice, and the voice can be downloaded again.
 */
const folder = () => new Directory(Paths.cache, 'voices');
const nameOf = (id: PackId) => `${id}-${voicePacks[id].sha256.slice(0, 8)}`;
/** Phonon is a folder of files, and the others are one file each. */
const placeOf = (id: PackId) =>
  id === 'phonon' ? new Directory(folder(), nameOf(id)) : new File(folder(), `${nameOf(id)}.onnx`);
function isWhole(id: PackId): boolean {
  if (!canRun(id)) return false;
  const place = placeOf(id);
  if (place instanceof File) return place.exists && place.size === voicePacks[id].bytes;
  return phonon!.isInstalled(place.uri);
}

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
  const state: PackState = { kind: isWhole(id) ? 'ready' : 'absent' };
  states.set(id, state);
  return state;
}

/** Where the voice is, or null when it isn't on the phone, also if iOS removed it a moment ago. */
export function voiceFile(id: PackId): string | null {
  if (stateOf(id).kind !== 'ready') return null;
  if (isWhole(id)) return placeOf(id).uri;
  setState(id, { kind: 'absent' });
  return null;
}

/** True once the voice is there. False when it was stopped or something went wrong. */
export async function downloadVoice(id: PackId): Promise<boolean> {
  if (voiceFile(id)) return true;
  const now = stateOf(id);
  if (now.kind === 'loading' || now.kind === 'preparing') return false;
  const { url, bytes, sha256, style, voices } = voicePacks[id];
  const stop = new AbortController();
  stops.set(id, stop);
  setState(id, { kind: 'loading', fraction: 0 });
  if (style) openWords();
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
    const place = placeOf(id);
    if (place instanceof File) {
      if (place.exists) place.delete();
      part.move(place);
    } else {
      setState(id, { kind: 'preparing' });
      await phonon!.install(
        part.uri,
        place.uri,
        voices.map(({ name }) => name),
      );
    }
    setState(id, { kind: 'ready' });
    return true;
  } catch (error) {
    // Only what went wrong with the file. Nothing of the journal is in it.
    if (!stop.signal.aborted) console.warn('Getting a voice:', error instanceof Error ? error.message : error);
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
  const place = placeOf(id);
  if (place.exists) place.delete();
  setState(id, { kind: 'absent' });
}

/** Frees the room of a voice the app doesn't offer any more, once the player uses another one. */
export function dropRetiredVoices(voiceId: string | null): void {
  for (const id of packIds) {
    if (voicePacks[id].retired && downloadedVoice(voiceId)?.packId !== id && stateOf(id).kind === 'ready')
      removeVoice(id);
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const usePackState = (id: PackId) => useSyncExternalStore(subscribe, () => stateOf(id));

/** The state of every voice, for a page that shows them together. */
export function usePackStates(): Record<PackId, PackState> {
  useSyncExternalStore(subscribe, () => packIds.map((id) => JSON.stringify(stateOf(id))).join());
  return Object.fromEntries(packIds.map((id) => [id, stateOf(id)])) as Record<PackId, PackState>;
}

const readyPacks = () => packIds.filter((id) => stateOf(id).kind === 'ready').join();
/** The voices that are on the phone. */
export const useReadyPacks = () => {
  const ready = useSyncExternalStore(subscribe, readyPacks);
  return packIds.filter((id) => ready.split(',').includes(id));
};
