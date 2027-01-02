/** Takes what Siri, Shortcuts or the Action button asked for, from modules/app-shortcuts. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

import { toAsked, type AskedOutside } from '@/domain/app/asked-outside';

import { whenUnlocked } from './app-lock';

declare class AppShortcuts extends NativeModule<{ onWanted: () => void }> {
  take(): { what: string; at: number } | null;
}

/** Null where the app was built without it, such as Expo Go, Android and a PC. */
const appShortcuts = requireOptionalNativeModule<AppShortcuts>('AppShortcuts');

export const hasAppShortcuts = appShortcuts !== null;

/**
 * Runs for each thing that was asked for, also for one that opened the app. It waits for the lock, because
 * all of them show or say something of the journal. `at` is when it was asked.
 */
export function onAskedOutside(run: (what: AskedOutside, at: Date) => void): () => void {
  if (!appShortcuts) return () => undefined;
  let callOff: (() => void) | undefined;
  const look = () => {
    const asked = toAsked(appShortcuts.take(), Date.now());
    if (!asked) return;
    callOff?.();
    callOff = whenUnlocked(() => run(asked.what, new Date(asked.at)));
  };
  look();
  const listener = appShortcuts.addListener('onWanted', look);
  return () => {
    callOff?.();
    listener.remove();
  };
}
