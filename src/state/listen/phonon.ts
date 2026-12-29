/** Connects to the voice Phonon. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

declare class Phonon extends NativeModule {
  isSupported(): boolean;
  isInstalled(folder: string): boolean;
  install(download: string, folder: string, speakers: string[]): Promise<void>;
  speak(folder: string, speaker: string, text: string): Promise<Uint8Array | null>;
  stop(): void;
  rest(): Promise<void>;
}

const found = requireOptionalNativeModule<Phonon>('Phonon');

/** From modules/phonon. Null before iOS 18, and where the app was built without it, such as Expo Go. */
export const phonon = found?.isSupported() ? found : null;
