/** The buttons for Listen on the lock screen. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

export type ListenCommand = 'play' | 'pause' | 'toggle' | 'forward' | 'back';

declare class ListenControls extends NativeModule<{
  onCommand: (event: { command: ListenCommand }) => void;
}> {
  /** `done` and `all` are seconds at normal speed, and `speed` is how many times as fast it talks. */
  playing(title: string, done: number, all: number, speed: number): Promise<void>;
  /** The same while it goes on, for when it is somewhere else or as fast as it wasn't before. */
  moved(done: number, all: number, speed: number): Promise<void>;
  paused(title: string, done: number, all: number): Promise<void>;
  /** How many seconds the arrows say. */
  setSkip(seconds: number): Promise<void>;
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
