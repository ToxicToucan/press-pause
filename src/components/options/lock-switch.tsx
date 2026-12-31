/** The switch for the Face ID lock. */

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, View } from 'react-native';

import { isDesktop } from '@/config/desktop';
import { isAndroid } from '@/config/phone';
import { appLock, useLockIsOn } from '@/state/app-lock';

import { AppText } from '@/components/ui/app-text';
import { SwitchRow } from '@/components/ui/switch-row';

const screenLock = isDesktop ? 'Windows Hello' : isAndroid ? 'your screen lock' : 'passcode';

/** What the lock asks for here, such as Face ID. Undefined where the app has no lock. */
export function useLockName() {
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
  if (!asksFor) return undefined;
  return asksFor === 'none' ? screenLock : asksFor;
}

/** Turns the lock on and off. Both ask for Face ID first, so it is known to work, and only the owner can turn it off. */
export function LockSwitch() {
  const isOn = useLockIsOn();
  const name = useLockName();
  const [problem, setProblem] = useState<string | null>(null);
  if (!appLock || !name) return null;

  // The phone asks for a face or code first, both to turn it on and off. So the switch waits for the
  // answer.
  async function change(on: boolean) {
    setProblem(null);
    try {
      const answer = await appLock!.setOn(on, on ? 'Turn on the lock' : 'Turn off the lock');
      if (answer === 'noPasscode') {
        setProblem(
          isDesktop
            ? 'Windows has no PIN yet. Set one in Windows Settings first, under Accounts, Sign-in options.'
            : isAndroid
              ? "Your phone has no screen lock. Set a PIN in the phone's Settings first."
              : "Your iPhone has no passcode. Set one in the iPhone's Settings first.",
        );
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
        {isDesktop
          ? 'Asks for your face, finger or PIN each time you open the app after closing it. It stays open while you play. The file of your journal isn’t locked by this.'
          : name === screenLock
            ? `Asks for ${isAndroid ? 'your PIN, pattern or password' : 'your iPhone’s passcode'} each time you open the app.`
            : `Asks for ${name} each time you open the app. If that fails, your ${isAndroid ? 'phone’s PIN' : 'iPhone’s passcode'} opens it.`}
      </AppText>
      {problem && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      )}
    </View>
  );
}
