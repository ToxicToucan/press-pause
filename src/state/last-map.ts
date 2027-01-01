/** Which map and floor the player looked at last, and the pin they just dropped. Kept until the app closes. */

import { useSyncExternalStore } from 'react';

import { Listeners } from '@/domain/basics/listeners';

const listeners = new Listeners();

/** Remembers something for each game or map, and tells the pages that show it when it changes. */
function remember<T>() {
  const left = new Map<string, T>();
  const find = (id: string) => left.get(id);
  return {
    find,
    keep: (id: string, value: T) => {
      if (left.has(id) && left.get(id) === value) return;
      left.set(id, value);
      listeners.tell();
    },
    use: (id: string) => useSyncExternalStore(listeners.add, () => find(id)),
  };
}

/** The map each game was left on. */
export const { keep: keepLastMap, use: useLastMap } = remember<string>();

/** The floor each map was left on. Null is all of them. `lastFloor` is for where a page only starts with it. */
export const { keep: keepLastFloor, use: useLastFloor, find: lastFloor } = remember<number | null>();

/** A pin that was just dropped, so the map can show it when the player is back there. */
let dropped: { map: string; pin: string } | null = null;

export const rememberDroppedPin = (map: string, pin: string) => void (dropped = { map, pin });
/** Only answers once. */
export function takeDroppedPin(map: string): string | null {
  if (dropped?.map !== map) return null;
  const { pin } = dropped;
  dropped = null;
  return pin;
}
