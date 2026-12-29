/** On iPhone Duo the clock sits in a strip at the side. This says how much of it is free for buttons. */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { useState, type PropsWithChildren } from 'react';
import { StyleSheet, type NativeSyntheticEvent, type ViewProps } from 'react-native';

import { ClockHeight, usualClockHeight } from '@/theme/layout';

type Props = ViewProps & { onChange: (event: NativeSyntheticEvent<{ end: number }>) => void };

/** From modules/clock-strip. Null where the app was built without it, such as Expo Go. */
const ClockStrip = requireOptionalNativeModule('ClockStrip') ? requireNativeView<Props>('ClockStrip') : null;

/**
 * Tells everything in it how far down the strip at the side of iPhone Duo the clock reaches.
 * A live activity of another app, such as a timer, pushes it further down.
 */
export function ClockStripProvider({ children }: PropsWithChildren) {
  const [height, setHeight] = useState(usualClockHeight);
  return (
    <ClockHeight value={height}>
      {children}
      {ClockStrip && (
        <ClockStrip
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          onChange={({ nativeEvent: { end } }) => setHeight(Math.ceil(end) + 2)}
        />
      )}
    </ClockHeight>
  );
}
