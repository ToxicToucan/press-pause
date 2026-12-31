/**
 * What the Windows app uses in place of app-lock.ts. Windows Hello asks for a face, a finger or the PIN, and
 * the program covers the journal, in desktop/app/src/lock.rs. The choice belongs to this PC and is not in the
 * journal, so neither a backup nor the sync brings a lock to another device. A browser has none.
 */

import { useEffect, useSyncExternalStore } from 'react';

import { Listeners } from '@/domain/basics/listeners';
import { desktop } from '@/config/desktop';
import type { Theme } from '@/theme';

import type { appLock as phoneLock, LockAnswer } from './app-lock';

type Status = { isOn: boolean; isLocked: boolean };

/** What the program said last. Locked until it answers, so nothing starts by itself behind the cover. */
let now: Status = { isOn: false, isLocked: desktop !== undefined };
let canAsk = true;
const listeners = new Listeners();
const heard = (status: Status) => {
  now = status;
  listeners.tell();
};
if (desktop) {
  desktop.hear<Status>('lock', heard);
  desktop.ask<Status>('lock_status').then(heard, () => heard({ isOn: false, isLocked: false }));
}
/** A PIN can be set in the settings of Windows in the meantime. */
const lookAgain = () =>
  void desktop?.ask<boolean>('lock_can_ask').then(
    (can) => {
      canAsk = can;
    },
    () => undefined,
  );
lookAgain();

type AppLock = Pick<NonNullable<typeof phoneLock>, 'isOn' | 'isLocked' | 'asksFor' | 'setOn'>;

export const appLock: AppLock | null = desktop
  ? {
      isOn: () => now.isOn,
      isLocked: () => now.isLocked,
      asksFor: () => {
        lookAgain();
        return canAsk ? 'Windows Hello' : 'none';
      },
      setOn: (isOn, reason) => desktop!.ask<LockAnswer>('lock_set', { isOn, reason }),
    }
  : null;

export const useLockIsOn = () => useSyncExternalStore(listeners.add, () => now.isOn);

/** Runs something once the app is open, at once when it isn't locked. Returns a way to call it off. */
export function whenUnlocked(run: () => void): () => void {
  if (!now.isLocked) {
    run();
    return () => undefined;
  }
  const stop = listeners.add(() => {
    if (now.isLocked) return;
    stop();
    run();
  });
  return stop;
}

/** Gives the page over a locked app the colors of the theme. */
export function useLockColors(theme: Pick<Theme, 'colors'> | undefined) {
  useEffect(() => {
    if (!theme) return;
    const { background, onBackground, mark, accent, onAccent, line } = theme.colors;
    const look = { background, text: onBackground, mark, button: accent, onButton: onAccent, line };
    desktop?.ask('lock_dress', { look }).catch(() => undefined);
  }, [theme]);
}
