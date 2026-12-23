import { requireOptionalNativeModule, type NativeModule } from 'expo';

export type ListenCommand = 'play' | 'pause' | 'toggle' | 'next' | 'previous';

declare class ListenControls extends NativeModule<{
  onCommand: (event: { command: ListenCommand }) => void;
}> {
  playing(title: string): Promise<void>;
  paused(title: string): Promise<void>;
  stopped(): Promise<void>;
}

/** All the lock screen ever says. Anyone can read it there, so it never names the game. */
export const lockScreenTitle = 'Recap';

/**
 * Keeps Listen going while the phone is locked, with its controls there and on headphones.
 * From modules/listen-controls. Null where the app was built without it, such as Expo Go.
 */
export const listenControls = requireOptionalNativeModule<ListenControls>('ListenControls');
