/** The picture of something that follows the finger. */

import { useEffect, useState, type PropsWithChildren } from 'react';
import { Animated, StyleSheet, View, type ViewInstance } from 'react-native';

import { isMotionReduced } from '@/state/haptics';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useAnimatedNumber } from './motion';
import { rectOf, type Rect } from '@/components/ui/rect';

const leaveMs = 140;

/** What is held, and for a moment more once it was let go, so its picture can fade. */
export function useLeaving<T>(held: T | null): T | null {
  const [shown, setShown] = useState(held);
  if (held && held !== shown) setShown(held);
  useEffect(() => {
    if (held || !shown) return;
    const timer = setTimeout(() => setShown(null), isMotionReduced() ? 0 : leaveMs);
    return () => clearTimeout(timer);
  }, [held, shown]);
  return shown;
}

type Props = PropsWithChildren<{
  testID: string;
  /** Where the thing itself is in the window, and the page this is drawn on. */
  rect: Rect;
  page: ViewInstance | null;
  offset: Animated.ValueXY;
  isLeaving: boolean;
  /** How large it gets when it is picked up. */
  grows: number;
}>;

/** A picture of what is dragged, which follows the finger over the whole page. */
export function Ghost({ testID, rect, page, offset, isLeaving, grows, children }: Props) {
  // The page doesn't move while something on it is dragged.
  const [corner] = useState(() => rectOf(page));
  const size = useAnimatedNumber(1);
  const there = useAnimatedNumber(1);
  useEffect(() => {
    if (isMotionReduced()) return size.setValue(Math.min(grows, 1.08));
    Animated.spring(size, {
      toValue: grows,
      stiffness: 320,
      damping: 16,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [size, grows]);
  useEffect(() => {
    if (!isLeaving) return there.setValue(1);
    Animated.timing(there, { toValue: 0, duration: leaveMs, useNativeDriver: true }).start();
  }, [isLeaving, there]);
  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      aria-hidden
      style={[
        styles.place,
        {
          left: rect.x - (corner?.x ?? 0),
          top: rect.y - (corner?.y ?? 0),
          width: rect.width,
          transform: offset.getTranslateTransform(),
        },
      ]}>
      <Animated.View style={{ opacity: there, transform: [{ scale: size }] }}>{children}</Animated.View>
    </Animated.View>
  );
}

type LineProps = {
  label: string;
  height: number;
  bold?: boolean;
  /** Where it would go. */
  note?: string | null;
};

/** For things in a list: the name on a line of its own. */
export function GhostLine({ label, height, bold, note }: LineProps) {
  const own = useStyles(makeStyles);
  return (
    <View style={[own.line, { height }]}>
      <AppText bold={bold} numberOfLines={1} style={own.label}>
        {label}
      </AppText>
      {note && (
        <AppText variant="small" numberOfLines={1} style={own.note}>
          {note}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ place: { position: 'absolute' } });

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    line: {
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.md,
      boxShadow: '0 8px 16px rgba(0, 0, 0, 0.45)',
    },
    label: { flex: 1 },
    note: { flexShrink: 1, maxWidth: '65%' },
  });
