/**
 * A finger on something that can be moved. React Native only tells of fingers there, so on a PC this
 * tells of the mouse in the same words.
 */

import { useLayoutEffect, useRef } from 'react';
import { Platform, type GestureResponderEvent } from 'react-native';

type Tell = (event: GestureResponderEvent) => void;
type Handling = { onTouchStart: Tell; onTouchMove: Tell; onTouchEnd: Tell; onTouchCancel?: Tell };

/** What a finger says first, before the browser makes up a mouse for pages that don't know fingers. */
let touchedAt = 0;
const madeUpFor = 1000;

if (Platform.OS === 'web') {
  document.addEventListener('touchend', () => void (touchedAt = Date.now()), true);
}

const asTouch = (event: MouseEvent, isDown: boolean) => {
  const { pageX, pageY, target } = event;
  const touches = isDown ? [{ pageX, pageY }] : [];
  return { target, nativeEvent: { pageX, pageY, touches } } as unknown as GestureResponderEvent;
};

/** Give the answer to a view. The finger or the mouse may leave it and is still followed. */
export function useTouchOrMouse(on: Handling): Handling {
  // The page can be drawn again while the mouse is down, and what it says then counts.
  const latest = useRef(on);
  useLayoutEffect(() => {
    latest.current = on;
  });
  const onMouseDown = ({ nativeEvent }: { nativeEvent: MouseEvent }) =>
    followMouse(nativeEvent, () => latest.current);
  return Platform.OS === 'web' ? ({ ...on, onMouseDown } as Handling) : on;
}

/**
 * Follows the mouse from the press until the button is let go, also outside of what it started on. To the
 * rest of the app it looks like a finger.
 */
function followMouse(down: MouseEvent, on: () => Handling) {
  if (down.button !== 0 || Date.now() - touchedAt < madeUpFor) return;
  const stop = new AbortController();
  const listen = (name: 'mousemove' | 'mouseup' | 'blur', heard: (event: MouseEvent) => void) =>
    window.addEventListener(name, heard as EventListener, { signal: stop.signal });
  listen('mousemove', (event) => {
    // The button was let go outside of the window.
    if (event.buttons % 2 === 1) return on().onTouchMove(asTouch(event, true));
    stop.abort();
    on().onTouchEnd(asTouch(event, false));
  });
  listen('mouseup', (event) => {
    if (event.button !== 0) return;
    stop.abort();
    on().onTouchEnd(asTouch(event, false));
  });
  listen('blur', () => {
    stop.abort();
    const { onTouchCancel, onTouchEnd } = on();
    (onTouchCancel ?? onTouchEnd)(asTouch(down, false));
  });
  on().onTouchStart(asTouch(down, true));
}
