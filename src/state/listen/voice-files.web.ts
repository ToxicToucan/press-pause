/** What the browser and the Windows app use in place of voice-files.ts. Only the Windows app can get voices. */

import { useSyncExternalStore } from 'react';

import { desktop, isDesktop } from '@/config/desktop';
import { packIds, pcPacks, type PackId } from '@/domain/listen/voice-packs';
import { hearingPack } from '@/state/hearing-pack';
import type { PackState } from '@/state/pack-state';
import { pcPack, type PcPack } from '@/state/pc-packs';

const packs = new Map<PackId, PcPack>();
for (const id of packIds) {
  const pack = isDesktop ? pcPacks[id] : undefined;
  if (!pack) continue;
  const files = pack.files.map(({ path, url = pack.url + path, ...file }) => ({ path, url, ...file }));
  packs.set(id, pcPack(`${id}-${pack.sha256.slice(0, 8)}`, files));
}

export const offeredPacks = packIds.filter((id) => packs.has(id));
export const canDownloadVoices = offeredPacks.length > 0;

const absent: PackState = { kind: 'absent' };
const stateOf = (id: PackId) => packs.get(id)?.state() ?? absent;

/** The name of its folder, or null when it isn't on the PC. */
export const voiceFile = (id: PackId): string | null =>
  stateOf(id).kind === 'ready' ? packs.get(id)!.name : null;

export const downloadVoice = async (id: PackId): Promise<boolean> => (await packs.get(id)?.get()) ?? false;
export const stopDownload = (id: PackId) => packs.get(id)?.stop();
export const removeVoice = (id: PackId) => packs.get(id)?.remove();

/** Frees the room of what this version of the app doesn't use. For when it starts, before any download. */
export function dropOldVoices(): void {
  const names = [...packs.values(), hearingPack].flatMap((pack) => pack?.name ?? []);
  desktop?.ask('pack_tidy', { names }).catch(() => undefined);
}

const subscribe = (listener: () => void) => {
  const stops = [...packs.values()].map((pack) => pack.subscribe(listener));
  return () => stops.forEach((stop) => stop());
};

export const usePackState = (id: PackId) => useSyncExternalStore(subscribe, () => stateOf(id));

/** The state of every voice, for a page that shows them together. */
export function usePackStates(): Record<PackId, PackState> {
  // Made from the answer itself. The builds keep what a hook returns until something it uses changes,
  // and asking `stateOf` again here wouldn't count.
  const states = useSyncExternalStore(subscribe, () =>
    JSON.stringify(packIds.map((id) => [id, stateOf(id)])),
  );
  return Object.fromEntries(JSON.parse(states)) as Record<PackId, PackState>;
}

const readyPacks = () => packIds.filter((id) => stateOf(id).kind === 'ready').join();
/** The voices that are on the PC. */
export const useReadyPacks = () => {
  const ready = useSyncExternalStore(subscribe, readyPacks);
  return packIds.filter((id) => ready.split(',').includes(id));
};
