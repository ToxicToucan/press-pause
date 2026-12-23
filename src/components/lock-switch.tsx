import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, View } from 'react-native';

import { appLock, useLockIsOn } from '@/state/app-lock';

import { AppText } from './app-text';
import { SwitchRow } from './switch-row';

/** Turns the lock on and off. Both ask for Face ID first, so it is known to work, and only the owner can turn it off. */
export function LockSwitch() {
  const isOn = useLockIsOn();
  const [asksFor, setAsksFor] = useState(() => appLock?.asksFor());
  // Face ID can be set up, or allowed for this app, in the iPhone's Settings in the meantime.
  useFocusEffect(
    useCallback(() => {
      const look = () => setAsksFor(appLock?.asksFor());
      look();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') look();
      });
      return () => listener.remove();
    }, []),
  );
  const [problem, setProblem] = useState<string | null>(null);
  if (!appLock || !asksFor) return null;

  const name = asksFor === 'none' ? 'passcode' : asksFor;
  async function change(on: boolean) {
    setProblem(null);
    try {
      const answer = await appLock!.setOn(on, on ? 'Turn on the lock' : 'Turn off the lock');
      if (answer === 'noPasscode') {
        setProblem("Your iPhone has no passcode. Set one in the iPhone's Settings first.");
      } else if (answer === 'failed') {
        setProblem("That didn't work. Try again.");
      }
    } catch {
      setProblem("That didn't work. Try again.");
    }
  }

  return (
    <View>
      <SwitchRow label={`Lock with ${name}`} on={isOn} waits onChange={(on) => void change(on)} />
      <AppText variant="small">
        {name === 'passcode'
          ? 'Asks for your iPhone’s passcode each time you open the app.'
          : `Asks for ${name} each time you open the app. If that fails, your iPhone’s passcode opens it.`}
      </AppText>
      {problem && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      )}
    </View>
  );
}
