/** Where the fingers are, out of what React Native says about a touch. */
import type { GestureResponderEvent } from 'react-native';

/** The first finger, from the corner of the window. The last one to let go is only in the event itself. */
export function fingerAt({ nativeEvent }: GestureResponderEvent): { x: number; y: number } {
  const { pageX, pageY } = nativeEvent.touches[0] ?? nativeEvent;
  return { x: pageX, y: pageY };
}

/** For pinching: the middle of one or two fingers, and how far apart they are. One finger is 0 apart. */
export function readFingers({ nativeEvent: { touches } }: GestureResponderEvent) {
  const [a, b = a] = touches;
  return {
    count: touches.length,
    x: (a.pageX + b.pageX) / 2,
    y: (a.pageY + b.pageY) / 2,
    apart: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
  };
}
