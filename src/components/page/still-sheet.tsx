/** Keeps iOS from pulling a page down while something on it is dragged. */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ViewProps } from 'react-native';

/** From modules/still-sheet. Null where the app was built without it, such as Expo Go. */
const Native = requireOptionalNativeModule('StillSheet') ? requireNativeView<ViewProps>('StillSheet') : null;

/**
 * Put this on a page that slides up while something on it is dragged. Without it iOS pulls the whole
 * page down and takes the touch away.
 */
export function StillSheet() {
  return Native && <Native pointerEvents="none" style={{ position: 'absolute' }} />;
}
