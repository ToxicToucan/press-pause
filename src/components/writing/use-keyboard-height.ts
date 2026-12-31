/** How high the keyboard stands. */

import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, useWindowDimensions, type KeyboardEvent } from 'react-native';

import { isMotionReduced } from '@/state/haptics';

/**
 * How much of the bottom of the window the keyboard covers. It also knows about one that was up already,
 * which KeyboardAvoidingView would miss. For something that fills the window.
 */
export function useKeyboardHeight(): number {
  const { height } = useWindowDimensions();
  const [top, setTop] = useState<number | null>(() => Keyboard.metrics?.()?.screenY ?? null);
  useEffect(() => {
    const move = ({ duration, endCoordinates }: KeyboardEvent) => {
      if (duration > 10 && !isMotionReduced()) {
        LayoutAnimation.configureNext({
          duration,
          update: { duration, type: LayoutAnimation.Types.keyboard },
        });
      }
      setTop(endCoordinates.screenY);
    };
    const listeners = [
      Keyboard.addListener('keyboardWillChangeFrame', move),
      // The one before can come too early to be heard here.
      Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => setTop(endCoordinates.screenY)),
      Keyboard.addListener('keyboardDidHide', () => setTop(null)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return top === null ? 0 : Math.max(0, height - top);
}
