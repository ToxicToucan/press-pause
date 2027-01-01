/** Connects to the voices Kokoro and Pocket. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

/** Voices that run on Core ML, each through a library of its own. */
export type CoreVoice = 'kokoro' | 'pocket';

declare class MoreVoices extends NativeModule {
  isSupported(): boolean;
  /** Only for a voice that `compiles`. The others are whole when their files are. */
  isInstalled(folder: string): boolean;
  prepare(voice: CoreVoice, folder: string): Promise<void>;
  speak(voice: CoreVoice, folder: string, speaker: string, text: string): Promise<Uint8Array | null>;
  /**
   * Says one line. `numbers` are the sounds of the words, and `styles` is how the speaker sounds. The answer
   * is how many numbers the timing has, the timing and the sound, as `Spoken` in modules/more-voices/ios has them.
   * Null when it was stopped on the way.
   */
  speakSounds(
    voice: CoreVoice,
    folder: string,
    numbers: number[][],
    styles: number[][],
  ): Promise<Uint8Array | null>;
  stop(): void;
  rest(): Promise<void>;
}

const found = requireOptionalNativeModule<MoreVoices>('MoreVoices');

/** From modules/more-voices. Null before iOS 18, and where the app was built without it, such as Expo Go. */
export const moreVoices = found?.isSupported() ? found : null;
