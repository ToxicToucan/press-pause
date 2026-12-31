/** The folders that slide in over the page where they don't fit beside it. */

import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet } from 'react-native';

import { buzz, isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import { borderWidth, useStyles, type Theme } from '@/theme';

import { useAnimatedNumber } from '@/components/touch/motion';
import type { TreeDragger } from './tree-drag';

/** Far enough, or fast enough, to be meant. */
const enough = { distance: 50, speed: 0.4 };
/** While writing, a finger in the words moves the cursor, so the swipe has to begin this close to the side. */
const edge = 36;
const glideMs = 160;

type Options = {
  isOn: boolean;
  onTurn: (on: boolean) => void;
  /** They lie over the page, and come along with the finger. Beside it they are only there or not. */
  isOver: boolean;
  width: number;
  /** The sides of the room for the folders and the page, in the window. */
  from: number;
  to: number;
  /** The folders are on the right, away from the buttons. */
  isOnRight: boolean;
  isWriting: boolean;
  dragger: TreeDragger;
};

/**
 * Swiping the folders in and out, from left to right and back. Give `handlers` to a view around both the
 * folders and the page.
 */
export function useFolderSwipe(options: Options) {
  const { isOn, onTurn, isOver, width, from, to, isOnRight, isWriting, dragger } = options;
  /** From 0, away, to 1. */
  const shown = useAnimatedNumber(isOn ? 1 : 0);
  const [isSwiped, setIsSwiped] = useState(false);
  /** They stay until they have slid away. */
  const [isThere, setIsThere] = useState(isOn);
  if (isOn && !isThere) setIsThere(true);
  useEffect(() => {
    if (isSwiped) return;
    const glide = Animated.timing(shown, {
      toValue: isOn ? 1 : 0,
      duration: isMotionReduced() ? 0 : glideMs,
      useNativeDriver: false,
    });
    glide.start(({ finished }) => {
      if (finished && !isOn) setIsThere(false);
    });
    return () => glide.stop();
  }, [isOn, isSwiped, shown]);

  const before = useRef(isOn);
  useEffect(() => {
    if (before.current === isOn) return;
    before.current = isOn;
    play(isOn ? 'page' : 'away');
  }, [isOn]);

  const handlers = useMemo(() => {
    /** How far it went the way that changes something. */
    const along = (dx: number) => (isOn === isOnRight ? dx : -dx);
    const settle = (isMeant: boolean) => {
      setIsSwiped(false);
      if (!isMeant) return;
      buzz('tick');
      onTurn(!isOn);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: ({ nativeEvent }, { dx, dy }) => {
        if (dragger.get().held || along(dx) < 10 || Math.abs(dx) < 2 * Math.abs(dy)) return false;
        const start = nativeEvent.pageX - dx;
        const away = isOnRight ? to - start : start - from;
        if (isOn) return isOver || away < width;
        return !isWriting || away < edge;
      },
      onPanResponderGrant: () => {
        if (!isOver) return;
        setIsSwiped(true);
        setIsThere(true);
      },
      onPanResponderMove: (_, { dx }) => {
        const by = Math.min(1, Math.max(0, along(dx) / width));
        if (isOver) shown.setValue(isOn ? 1 - by : by);
      },
      onPanResponderRelease: (_, { dx, vx }) =>
        settle(along(dx) > enough.distance || along(vx) > enough.speed),
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => settle(false),
    }).panHandlers;
  }, [isOn, isOnRight, isOver, isWriting, onTurn, dragger, shown, width, from, to]);
  return { handlers, shown, isThere: isOver && isThere };
}

type Props = PropsWithChildren<{
  isOn: boolean;
  shown: Animated.Value;
  width: number;
  /** How far down the folders begin, and where the page goes dark. */
  top: number;
  shadeTop: number;
  onClose: () => void;
}>;

/** The folders over the page, for a screen without room for both. */
export function Drawer({ isOn, shown, width, top, shadeTop, onClose, children }: Props) {
  const styles = useStyles(makeStyles);
  const left = shown.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });
  return (
    <>
      <Animated.View
        pointerEvents={isOn ? 'auto' : 'none'}
        aria-hidden={!isOn}
        accessibilityElementsHidden={!isOn}
        style={[styles.shade, { top: shadeTop, opacity: shown }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the folders"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        pointerEvents={isOn ? 'auto' : 'none'}
        aria-hidden={!isOn}
        accessibilityElementsHidden={!isOn}
        onAccessibilityEscape={onClose}
        style={[styles.drawer, { width, paddingTop: top, transform: [{ translateX: left }] }]}>
        {children}
      </Animated.View>
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    shade: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
    drawer: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      borderRightWidth: borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.background,
    },
  });
