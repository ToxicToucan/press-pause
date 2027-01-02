/**
 * Whether VoiceOver is on. What goes away by itself stays for someone who finds it by hearing. On a PC it
 * is always no.
 */

import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export function useScreenReader(): boolean {
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    // A browser can't tell, and its answer there is always yes.
    if (Platform.OS === 'web') return;
    AccessibilityInfo.isScreenReaderEnabled().then(setIsOn, () => undefined);
    const listener = AccessibilityInfo.addEventListener('screenReaderChanged', setIsOn);
    return () => listener.remove();
  }, []);
  return isOn;
}
