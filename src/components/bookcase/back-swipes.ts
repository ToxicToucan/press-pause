/** Fingers on the back of a box that is up close: pulled down it goes back, swiped to a side the next one comes. */

import { useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import { buzz } from '@/state/haptics';
import { atRest, type Grip } from './up-close-box';

/** This far, or this fast after a little way, is meant. In points, and points for each millisecond. */
export const meant = { pull: 64, slide: 70, little: 24, speed: 0.45 };
/** Without another one there it hardly moves. */
const stiff = 0.22;

type Options = {
  grip: SharedValue<Grip>;
  /** From the top of the window down to here a pull always counts. Under it only when the page is at its top. */
  isAtTop: (y: number) => boolean;
  /** Keeps the page from scrolling meanwhile. */
  still: (on: boolean) => void;
  /** Nothing of this while something is written. */
  isOff: boolean;
  hasBefore: boolean;
  hasAfter: boolean;
  onBeside: (way: 1 | -1) => void;
  onClose: () => void;
};

const where = ({ nativeEvent }: GestureResponderEvent) => {
  const { pageX, pageY } = nativeEvent.touches[0] ?? nativeEvent;
  return { x: pageX, y: pageY };
};

export function useBackSwipes({
  grip,
  isAtTop,
  still,
  isOff,
  hasBefore,
  hasAfter,
  onBeside,
  onClose,
}: Options) {
  const finger = useRef<{
    x: number;
    y: number;
    does: 'pull' | 'slide' | 'scroll' | null;
    last: { at: number; time: number };
    speed: number;
  } | null>(null);
  const isMine = () => finger.current?.does === 'pull' || finger.current?.does === 'slide';
  const end = (counts: boolean) => {
    const was = finger.current;
    const wasMine = isMine();
    finger.current = null;
    if (!was || !wasMine) return;
    still(false);
    const { pull, slide } = grip.get();
    grip.set(atRest);
    if (!counts) return;
    const isEnough = (far: number, enough: number, speed: number) =>
      far > enough || (far > meant.little && speed > meant.speed);
    if (was.does === 'pull') {
      if (isEnough(pull, meant.pull, was.speed)) onClose();
      return;
    }
    const way = slide < 0 ? 1 : -1;
    if (!(way === 1 ? hasAfter : hasBefore) || !isEnough(Math.abs(slide), meant.slide, was.speed * -way))
      return;
    buzz('tick');
    onBeside(way);
  };
  const touches = useTouchOrMouse({
    onTouchStart: (event) => {
      // A second finger ends it.
      if (finger.current) return end(false);
      if (isOff) return;
      finger.current = { ...where(event), does: null, last: { at: 0, time: Date.now() }, speed: 0 };
    },
    onTouchMove: (event) => {
      const from = finger.current;
      if (!from || from.does === 'scroll') return;
      const now = where(event);
      const [dx, dy] = [now.x - from.x, now.y - from.y];
      if (!from.does) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx))
          from.does = dy > 0 && isAtTop(from.y) ? 'pull' : 'scroll';
        else if (Math.abs(dx) > 14 && Math.abs(dx) > 2 * Math.abs(dy)) from.does = 'slide';
        if (!isMine()) return;
        still(true);
        // It begins right there, without a jump.
        Object.assign(from, now);
        return;
      }
      const isPull = from.does === 'pull';
      const at = isPull ? dy : dx;
      const time = Date.now();
      const ms = Math.max(1, time - from.last.time);
      from.speed = from.speed * 0.6 + (0.4 * (at - from.last.at)) / ms;
      from.last = { at, time };
      const isThere = isPull || (dx < 0 ? hasAfter : hasBefore);
      grip.set({
        ...atRest,
        isHeld: true,
        ...(isPull ? { pull: Math.max(0, dy) } : { slide: dx * (isThere ? 1 : stiff) }),
      });
    },
    onTouchEnd: () => end(true),
    onTouchCancel: () => end(false),
  });
  return {
    ...touches,
    // Then no button under the finger is pressed.
    onMoveShouldSetResponderCapture: isMine,
    onResponderTerminationRequest: () => false,
  };
}
