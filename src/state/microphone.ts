/** The speech recognizer of the phone. */

import { requireOptionalNativeModule } from 'expo';
import type { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

type Whole = typeof ExpoSpeechRecognitionModule;
type Events = {
  start: () => void;
  result: (heard: { isFinal: boolean; results: { transcript: string }[] }) => void;
  error: (what: { error: string }) => void;
  end: () => void;
};

/** What talking instead of typing needs. The Windows app has its own, in microphone.web.ts. */
export type Microphone = Pick<Whole, 'start' | 'stop' | 'abort' | 'supportsOnDeviceRecognition'> & {
  requestMicrophonePermissionsAsync: () => Promise<{ granted: boolean }>;
  getSupportedLocales: (options: object) => Promise<{ locales: string[] }>;
  addListener: <Name extends keyof Events>(name: Name, heard: Events[Name]) => { remove: () => void };
  setAudioSessionActiveIOS: Whole['setAudioSessionActiveIOS'];
};

/**
 * Null where the app was built without it, such as Expo Go and the browser preview.
 * Only the types come from the package, because importing its code stops the app there.
 */
export const microphone: Microphone | null = requireOptionalNativeModule<Whole>(
  'ExpoSpeechRecognition',
) as Microphone | null;
