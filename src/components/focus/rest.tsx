/** When the buttons of Focus Mode leave, and how a touch brings them back. */

import { useIsFocused } from 'expo-router';
import { createContext, use, useCallback, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { View, type GestureResponderEvent } from 'react-native';

import { fingerAt } from '@/components/touch/fingers';
import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import { useFocusRest } from '@/state/preferences';
import { useScreenReader } from '@/state/screen-reader';

/** Whether the buttons are away, and how a tap on nothing sends them off. */
export const RestContext = createContext({ isResting: false, onEmptyTap: () => undefined as void });
export const useIsResting = () => use(RestContext).isResting;

/** A finger that moved further than this dragged something, and that brings nothing back. */
const slack = 8;

/**
 * The buttons leave after a while without a touch, or with a tap on empty space. Any tap brings them back,
 * except on what stays. `isBusy` keeps them, such as while a list is open. They never leave while
 * VoiceOver is on, because someone who can't see the page wouldn't know why a button is gone.
 */
export function useRest(isBusy: boolean) {
  const seconds = Number(useFocusRest() ?? 0);
  const isHere = useIsFocused();
  const isHeard = useScreenReader();
  const [isAway, setIsAway] = useState(false);
  /** Goes up at each touch, which starts the time over. */
  const [touched, setTouched] = useState(0);
  const from = useRef({ x: 0, y: 0, wasAway: false, moved: false });
  /** Set by what stays, just before the page hears of the same touch. */
  const isOnStay = useRef(false);
  const canLeave = isHere && !isBusy && !isHeard;
  const isResting = isAway && canLeave;
  useEffect(() => {
    if (!canLeave || isAway || seconds === 0) return;
    const timer = setTimeout(() => setIsAway(true), seconds * 1000);
    return () => clearTimeout(timer);
  }, [canLeave, isAway, seconds, touched]);
  // Whoever comes back from a form or a list wants to go on.
  const [couldLeave, setCouldLeave] = useState(canLeave);
  if (couldLeave !== canLeave) {
    setCouldLeave(canLeave);
    setIsAway(false);
  }
  const follow = (event: GestureResponderEvent) => {
    const { x, y } = fingerAt(event);
    if (Math.hypot(x - from.current.x, y - from.current.y) > slack) from.current.moved = true;
  };
  const touches = useTouchOrMouse({
    onTouchStart: (event) => {
      from.current = { ...fingerAt(event), wasAway: isResting && !isOnStay.current, moved: false };
      isOnStay.current = false;
      setTouched((count) => count + 1);
    },
    onTouchMove: follow,
    onTouchEnd: (event) => {
      follow(event);
      if (from.current.wasAway && !from.current.moved) setIsAway(false);
    },
  });
  const onEmptyTap = useCallback(() => {
    if (!from.current.wasAway && !from.current.moved) setIsAway(true);
  }, []);
  const onStay = useCallback(() => {
    isOnStay.current = true;
  }, []);
  return {
    isResting,
    onEmptyTap,
    onStay,
    /** For the view around the whole page. A tap that nothing in it took was on empty space. */
    touches: { ...touches, onStartShouldSetResponder: () => true, onResponderRelease: onEmptyTap },
  };
}

/** What is in it takes no taps while the buttons are away, so the tap that brings them back does nothing else. */
export const Sleeps = ({ fills, children }: PropsWithChildren<{ fills?: boolean }>) => (
  <View pointerEvents={useIsResting() ? 'none' : 'auto'} style={fills && { flexGrow: 1 }}>
    {children}
  </View>
);

/** What is in it is never empty space, such as a website, whose own links the app can't see. */
export const TakesTaps = ({ children }: PropsWithChildren) => (
  <View style={{ flex: 1 }} onStartShouldSetResponder={() => true}>
    {children}
  </View>
);
