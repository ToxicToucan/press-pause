/** The speech recognizer of the phone. */

import { requireOptionalNativeModule } from 'expo';
import type { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

/**
 * Null where the app was built without it, such as Expo Go and the browser preview.
 * Only the types come from the package, because importing its code stops the app there.
 */
export const microphone =
  requireOptionalNativeModule<typeof ExpoSpeechRecognitionModule>('ExpoSpeechRecognition');
