import { requireOptionalNativeModule, type NativeModule } from 'expo';

/** These voices run on Core ML, each through a library of its own. */
export type CoreVoice = 'pocket' | 'qwen';

declare class MoreVoices extends NativeModule {
  isSupported(): boolean;
  prepare(voice: CoreVoice, folder: string): Promise<void>;
  speak(voice: CoreVoice, folder: string, speaker: string, text: string): Promise<Uint8Array | null>;
  stop(): void;
  rest(): Promise<void>;
}

const found = requireOptionalNativeModule<MoreVoices>('MoreVoices');

/** From modules/more-voices. Null before iOS 18, and where the app was built without it, such as Expo Go. */
export const moreVoices = found?.isSupported() ? found : null;
