/** The booklet of a case on its way out of the lid, until it is as large as the page, and back. */

import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { Rect } from '@/components/ui/rect';

const growMs = 320;
const shrinkMs = 240;

type Props = {
  /** Where it lies in the lid, on the page. */
  from: Rect;
  page: { width: number; height: number };
  goesBack: boolean;
  onOut: () => void;
  onBack: () => void;
  children: ReactNode;
};

/** It is laid out as large as the page and made small, so it only has to move. */
export function GrowingBooklet({ from, page, goesBack, onOut, onBack, children }: Props) {
  const [out] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const move = Animated.timing(out, {
      toValue: goesBack ? 0 : 1,
      duration: goesBack ? shrinkMs : growMs,
      easing: goesBack ? Easing.in(Easing.quad) : Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    move.start(({ finished }) => finished && (goesBack ? onBack() : onOut()));
    return () => move.stop();
    // The two functions only say what comes next. New ones must not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goesBack, out]);
  const between = (start: number, end: number) =>
    out.interpolate({ inputRange: [0, 1], outputRange: [start, end] });
  return (
    <Animated.View
      testID="growing-booklet"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        {
          transform: [
            { translateX: between(from.x + from.width / 2 - page.width / 2, 0) },
            { translateY: between(from.y + from.height / 2 - page.height / 2, 0) },
            { scaleX: between(from.width / page.width, 1) },
            { scaleY: between(from.height / page.height, 1) },
          ],
        },
      ]}>
      <View style={styles.paper}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  paper: { flex: 1, overflow: 'hidden', backgroundColor: '#e9e3d2' },
});
