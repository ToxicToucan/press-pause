import { ImpactFeedbackStyle, impactAsync, NotificationFeedbackType, notificationAsync } from 'expo-haptics';
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

/** The buzz can be turned off in More. Movement follows Reduce Motion on the phone. */
const now = { buzzes: true, isStill: false };

const buzzes = {
  /** Something was held and its options open. */
  hold: () => impactAsync(ImpactFeedbackStyle.Medium),
  /** Something was ticked, paused or gone on with. */
  tick: () => impactAsync(ImpactFeedbackStyle.Light),
  /** A session began or ended. */
  done: () => notificationAsync(NotificationFeedbackType.Success),
};

/** A tap from the phone itself. Phones without one, or in Low Power Mode, stay quiet. */
export function buzz(kind: keyof typeof buzzes) {
  if (now.buzzes) buzzes[kind]().catch(() => undefined);
}

export const isStill = () => now.isStill;

/** Keeps the two choices up to date. Used once, around the whole app. */
export function useFeel(buzzIsOn: boolean | undefined) {
  useEffect(() => {
    now.buzzes = buzzIsOn ?? false;
  }, [buzzIsOn]);
  useEffect(() => {
    const set = (isReduced: boolean) => {
      now.isStill = isReduced;
    };
    AccessibilityInfo.isReduceMotionEnabled().then(set, () => undefined);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    return () => listener.remove();
  }, []);
}
