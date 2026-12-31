/** Connects the app to the lock: Face ID on the iPhone, a fingerprint, face or PIN on Android. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { useEffect, useSyncExternalStore } from 'react';

import type { Theme } from '@/theme';

export type LockAnswer = 'yes' | 'no' | 'noPasscode' | 'failed';

declare class AppLock extends NativeModule<{
  onChange: (event: { isOn: boolean; isLocked: boolean }) => void;
}> {
  isOn(): boolean;
  isLocked(): boolean;
  /**
   * What this phone asks for, by its own name, so the switch in Options can say "Face ID" where that is
   * what comes.
   */
  asksFor():
    | 'Windows Hello'
    | 'Face ID'
    | 'Touch ID'
    | 'passcode'
    | `your ${'fingerprint' | 'face' | 'screen lock'}`
    | 'none';
  dress(look: Record<string, string>): void;
  setOn(isOn: boolean, reason: string): Promise<LockAnswer>;
}

/**
 * The lock from modules/app-lock, off until the player turns it on. Null where the app was built
 * without it, such as Expo Go. The choice belongs to the phone and is not in the journal, so a
 * backup never brings a lock to another phone.
 */
export const appLock = requireOptionalNativeModule<AppLock>('AppLock');

const subscribe = (tell: () => void) => {
  const listener = appLock?.addListener('onChange', tell);
  return () => listener?.remove();
};

export const useLockIsOn = () => useSyncExternalStore(subscribe, () => appLock?.isOn() ?? false);

/**
 * Runs something once the app is open, at once when it isn't locked. For what starts by itself,
 * such as the microphone from a shortcut. Returns a way to call it off.
 */
export function whenUnlocked(run: () => void): () => void {
  let isDone = false;
  const tryNow = () => {
    if (isDone || appLock?.isLocked()) return;
    isDone = true;
    listener?.remove();
    run();
  };
  // Listening comes first, or an answer in between would be missed.
  const listener = appLock?.addListener('onChange', tryNow);
  tryNow();
  return () => {
    isDone = true;
    listener?.remove();
  };
}

/** Gives the page over a locked app the colors of the theme. */
export function useLockColors(theme: Pick<Theme, 'colors' | 'statusBar'> | undefined) {
  useEffect(() => {
    if (!theme) return;
    const { colors, statusBar } = theme;
    appLock?.dress({
      title: 'Your journal is locked',
      unlock: 'Unlock',
      reason: 'Open your journal',
      statusBar,
      background: colors.background,
      text: colors.onBackground,
      mark: colors.mark,
      button: colors.accent,
      onButton: colors.onAccent,
      line: colors.line,
    });
  }, [theme]);
}
