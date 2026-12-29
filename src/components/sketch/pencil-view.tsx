/** Tells an Apple Pencil from a finger, where the phone can. */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { View, type NativeSyntheticEvent, type ViewProps } from 'react-native';

/** Where the tip is on the view, as pairs of x and y. There can be several since the last time. */
export type PencilTouch = { phase: 'down' | 'move' | 'up' | 'cancel'; points: number[] };

type Props = ViewProps & { onPencil: (event: NativeSyntheticEvent<PencilTouch>) => void };

/** From modules/pencil. Null where the app was built without it, such as Expo Go. A pen is a finger there. */
const Native = requireOptionalNativeModule('Pencil') ? requireNativeView<Props>('Pencil') : null;

export function PencilView({ onPencil, ...props }: Props) {
  return Native ? <Native {...props} onPencil={onPencil} /> : <View {...props} />;
}
