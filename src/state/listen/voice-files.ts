/** The files of downloaded voices: fetching, checking and removing them. */

import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import { Listeners } from '@/domain/basics/listeners';
import { packIds, voicePacks, type PackId, type VoiceFile } from '@/domain/listen/voice-packs';

import type { PackState } from '@/state/pack-state';

import { moreVoices, type CoreVoice } from './kokoro-and-pocket';
import { phonon } from './phonon';
import { pokka } from './pokka';
import { openWords } from './voice-engine';

/** Phonon comes as one packed file. The others are a folder of files. */
const isPacked = (id: PackId) => id === 'phonon';
const engineOf = (id: PackId) => (id === 'phonon' ? phonon : id === 'pokka' ? pokka : moreVoices);
const canRun = (id: PackId) => engineOf(id) !== null;
/** The voices a player can get here. Expo Go and the browser have none. */
export const offeredPacks = packIds.filter(canRun);
export const canDownloadVoices = offeredPacks.length > 0;

/**
 * The cache folder stays out of iCloud backups. iOS may empty it when the phone is nearly full.
 * Then Listen goes back to the phone's voice, and the voice can be downloaded again.
 */
const folder = () => new Directory(Paths.cache, 'voices');
const nameOf = (id: PackId) => `${id}-${voicePacks[id].sha256.slice(0, 8)}`;
const placeOf = (id: PackId) => new Directory(folder(), nameOf(id));
const fileIn = (id: PackId, { path }: VoiceFile) => new File(folder(), nameOf(id), path);
function hasFile(id: PackId, file: VoiceFile): boolean {
  const place = fileIn(id, file);
  return place.exists && place.size === file.bytes;
}
/** Is every file of this voice on the phone? A download can stop halfway, and half a voice crashes. */
function isWhole(id: PackId): boolean {
  if (!canRun(id)) return false;
  const { uri } = placeOf(id);
  if (isPacked(id)) return phonon!.isInstalled(uri);
  const { files, compiles } = voicePacks[id];
  return compiles ? moreVoices!.isInstalled(uri) : files!.every((file) => hasFile(id, file));
}

const states = new Map<PackId, PackState>();
const stops = new Map<PackId, AbortController>();
const listeners = new Listeners();

function setState(id: PackId, state: PackState) {
  states.set(id, state);
  listeners.tell();
}

/**
 * How it stands with a voice. Looking at all of its files takes a moment, so that is only done the first
 * time.
 */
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

type Fetch = { url: string; bytes: number; sha256: string };
/** Gets one file under another name until it is known to be whole, so half a voice is never used. */
async function fetchFile(
  { url, bytes, sha256 }: Fetch,
  part: File,
  signal: AbortSignal,
  onBytes: (bytes: number) => void,
) {
  if (part.exists) part.delete();
  await File.downloadFileAsync(url, part, {
    signal,
    onProgress: ({ bytesWritten }) => onBytes(Math.min(bytes, bytesWritten)),
  });
  if (signal.aborted) throw new Error('Stopped');
  if ((await part.digest('SHA-256')).toLowerCase() !== sha256)
    throw new Error('The voice did not arrive whole.');
}

async function putInPlace(part: File, place: File) {
  if (place.exists) place.delete();
  // Not there until this is over, and a voice that opens sooner finds a file missing.
  await part.move(place);
}

/** True once the voice is there. False when it was stopped or something went wrong. */
export async function downloadVoice(id: PackId): Promise<boolean> {
  if (voiceFile(id)) return true;
  const now = stateOf(id);
  if (now.kind === 'loading' || now.kind === 'preparing') return false;
  const pack = voicePacks[id];
  const stop = new AbortController();
  stops.set(id, stop);
  setState(id, { kind: 'loading', fraction: 0 });
  if (pack.style) openWords();
  // A new one each time, because moving a file changes where its object points.
  const newPart = () => new File(folder(), `${id}.part`);
  const place = placeOf(id);
  let shown = 0;
  const show = (bytes: number) => {
    const fraction = Math.min(1, bytes / pack.bytes);
    if (fraction - shown < 0.01 || stop.signal.aborted) return;
    shown = fraction;
    setState(id, { kind: 'loading', fraction });
  };
  try {
    folder().create({ intermediates: true, idempotent: true });
    if (!isPacked(id)) {
      let done = 0;
      for (const file of pack.files!) {
        // What arrived before the connection broke is kept, because this can be a lot.
        if (!hasFile(id, file)) {
          const { url = pack.url + file.path, bytes, sha256 } = file;
          const before = done;
          const part = newPart();
          await fetchFile({ url, bytes, sha256 }, part, stop.signal, (now) => show(before + now));
          const own = fileIn(id, file);
          own.parentDirectory.create({ intermediates: true, idempotent: true });
          await putInPlace(part, own);
        }
        done += file.bytes;
        show(done);
      }
      setState(id, { kind: 'preparing' });
      try {
        if (id === 'pokka') await pokka!.prepare(place.uri);
        else await moreVoices!.prepare(id as CoreVoice, place.uri);
      } catch (error) {
        // It doesn't run here, so it shouldn't take up room either.
        if (place.exists) place.delete();
        throw error;
      }
    } else {
      const part = newPart();
      await fetchFile(pack, part, stop.signal, show);
      setState(id, { kind: 'preparing' });
      await phonon!.install(
        part.uri,
        place.uri,
        pack.voices.map(({ name }) => name),
      );
    }
    setState(id, { kind: 'ready' });
    return true;
  } catch (error) {
    // Only what went wrong with the file. Nothing of the journal is in it.
    const reason = error instanceof Error ? error.message : String(error);
    if (!stop.signal.aborted) console.warn('Getting a voice:', reason);
    try {
      const part = newPart();
      if (part.exists) part.delete();
      if (stop.signal.aborted && place.exists) place.delete();
    } catch {
      // What is left is in the cache, so iOS clears it.
    }
    const at = stateOf(id).kind === 'preparing' ? 'opening' : 'download';
    setState(id, stop.signal.aborted ? { kind: 'absent' } : { kind: 'failed', at, reason });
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

/** Frees the room of voices this version of the app doesn't have. For when it starts, before any download. */
export function dropOldVoices(): void {
  if (!folder().exists) return;
  const known = packIds.map(nameOf);
  for (const place of folder().list()) if (!known.includes(place.name)) place.delete();
}

export const usePackState = (id: PackId) => useSyncExternalStore(listeners.add, () => stateOf(id));

/** The state of every voice, for a page that shows them together. */
export function usePackStates(): Record<PackId, PackState> {
  // Made from the answer itself. The builds keep what a hook returns until something it uses changes,
  // and asking `stateOf` again here wouldn't count.
  const states = useSyncExternalStore(listeners.add, () =>
    JSON.stringify(packIds.map((id) => [id, stateOf(id)])),
  );
  return Object.fromEntries(JSON.parse(states)) as Record<PackId, PackState>;
}

const readyPacks = () => packIds.filter((id) => stateOf(id).kind === 'ready').join();
/** The voices that are on the phone. */
export const useReadyPacks = () => {
  const ready = useSyncExternalStore(listeners.add, readyPacks);
  return packIds.filter((id) => ready.split(',').includes(id));
};
