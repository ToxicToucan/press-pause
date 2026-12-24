import { useState } from 'react';
import { View } from 'react-native';

/**
 * Stands in for react-native-reanimated, whose own stand-in stops in Jest. Everything is where it is
 * going at once, because nothing is drawn here.
 */
export default { View };

export function useSharedValue<T>(start: T) {
  const [shared] = useState(() => {
    let now = start;
    return {
      get: () => now,
      set: (next: T) => {
        now = next;
      },
    };
  });
  return shared;
}

export const useAnimatedStyle = <T>(style: () => T) => style();
export const withSpring = (to: number) => to;
export const withTiming = (to: number) => to;
const same = (value: number) => value;
export const Easing = { out: () => same, inOut: () => same, cubic: same };
