/** Keeps the screen on while a page or a session needs it. */

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useId } from 'react';

import { useScreenStaysOn } from './preferences';
import { useRunningGame } from './records';

/** The screen doesn't go dark by itself while this is on and the app is in front. Several can ask at once. */
export function useKeepAwakeWhile(isOn: boolean) {
  const tag = useId();
  useEffect(() => {
    if (!isOn) return;
    // A browser may refuse, and then the screen goes dark as always.
    const asked = activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => void asked.then(() => deactivateKeepAwake(tag)).catch(() => undefined);
  }, [isOn, tag]);
}

/** While the timer of a game runs, for players who turned that on. A pause lets the screen go dark. */
export function useAwakeWhilePlaying() {
  const staysOn = useScreenStaysOn();
  const running = useRunningGame();
  useKeepAwakeWhile(Boolean(staysOn && running));
}
