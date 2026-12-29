/** The buttons for Listen on the lock screen. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

export type ListenCommand = 'play' | 'pause' | 'toggle' | 'forward' | 'back';

declare class ListenControls extends NativeModule<{
  onCommand: (event: { command: ListenCommand }) => void;
}> {
  playing(title: string): Promise<void>;
  paused(title: string): Promise<void>;
  stopped(): Promise<void>;
}

/** All the lock screen ever says. Anyone can read it there, so it never names the game or what is read. */
export const lockScreenTitles = { recap: 'Recap', page: 'Journal' } as const;
export type LockScreenTitle = (typeof lockScreenTitles)[keyof typeof lockScreenTitles];

/**
 * Keeps Listen going while the phone is locked, with its controls there and on headphones.
 * From modules/listen-controls. Null where the app was built without it, such as Expo Go.
 */
export const listenControls = requireOptionalNativeModule<ListenControls>('ListenControls');
