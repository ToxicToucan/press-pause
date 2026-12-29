/** Which program on this PC a game of the journal is, and starting it. Empty everywhere but in the Windows app. */

import { useSyncExternalStore } from 'react';

import { programOf } from '@/domain/sessions/play-watch';

import type { Follower } from './play-watch';

let follower: Follower | null = null;
const waiting = new Set<() => void>();
export const setFollower = (next: Follower | null) => {
  follower = next;
  for (const tell of waiting) tell();
};
const onFollower = (tell: () => void) => {
  waiting.add(tell);
  return () => void waiting.delete(tell);
};

/** What keeps the timer in step, once the app has opened. */
export const useFollower = () => useSyncExternalStore(onFollower, () => follower);

const nothing = () => () => undefined;

/** Null on a phone. */
export function usePcGame(gameId: string) {
  const current = useFollower();
  const watched = useSyncExternalStore(current?.subscribe ?? nothing, () => current?.read() ?? null);
  if (!current || !watched?.settings) return null;
  const { settings, status } = watched;
  const key = programOf(settings, gameId);
  return {
    /** The name of its file, such as hades.exe. Null until one is known. */
    file: key && (key.split('\\').at(-1) ?? key),
    /** Its window is open now. */
    isOpen: key !== null && status?.game?.key === key,
    /** The session begins by itself when the game is there. */
    startsSession: settings.isOn && settings.starts,
    play: () => (key ? current.play(key) : Promise.resolve()),
    pick: (name: string) => current.pick({ journalId: gameId, name }),
  };
}
