/** Android's own Back, by a button or a swipe from the edge. The iPhone has none. */

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

import { isAndroid } from '@/config/phone';

/**
 * Android's Back does `onBack` instead of leaving the page, while `isOn`. The last one that was turned on
 * goes first. A `Modal` has `onRequestClose` for this.
 */
export function useBackKey(onBack: () => void, isOn = true) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useFocusEffect(
    useCallback(() => {
      if (!isAndroid || !isOn) return;
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        latest.current();
        return true;
      });
      return () => listener.remove();
    }, [isOn]),
  );
}
