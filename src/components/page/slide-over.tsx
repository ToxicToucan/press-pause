/** Pulls a title bar aside to show what can be done with its box. */

import { useEffect, useMemo, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

import { buzz, isMotionReduced } from '@/state/haptics';
import { space } from '@/theme';

import type { BoxControls } from './box-context';
import { Button } from '@/components/ui/button';
import { useAnimatedNumber } from '@/components/touch/motion';
import type { MenuItem } from '@/components/ui/menu';

const optionsWidth = 172;
/** Far enough, or fast enough, to be meant. */
const enough = { distance: 50, speed: 0.4 };

type Slide = {
  x: Animated.Value;
  /** For a view around the title bar, where the swipe has to begin. */
  handlers: ReturnType<typeof PanResponder.create>['panHandlers'];
};

/** Lets a box be pulled to the left by its title bar. Null when it isn't a box on a page. */
export function useSlide(box: BoxControls | null): Slide {
  const x = useAnimatedNumber(0);
  const isOpen = box?.slide === 'open';
  const canSlide = box !== null && !box.isArranging;
  const setSlide = box?.setSlide;
  // Also when another box is pulled, or the boxes are being arranged.
  useEffect(() => {
    if (box && box.slide !== 'moving') glide(x, isOpen ? -optionsWidth : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the slide itself moves it
  }, [box?.slide, isOpen, x]);
  const handlers = useMemo(() => {
    const from = isOpen ? -optionsWidth : 0;
    const settle = (open: boolean) => {
      setSlide?.(open ? 'open' : null);
      glide(x, open ? -optionsWidth : 0);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
        canSlide && Math.abs(dx) > 10 && Math.abs(dx) > 2 * Math.abs(dy) && (isOpen || dx < 0),
      onPanResponderGrant: () => setSlide?.('moving'),
      onPanResponderMove: (_, { dx }) => x.setValue(Math.min(0, Math.max(-optionsWidth, from + dx))),
      onPanResponderRelease: (_, { dx, vx }) => {
        const isMeant = isOpen
          ? dx > enough.distance || vx > enough.speed
          : dx < -enough.distance || vx < -enough.speed;
        if (isMeant) buzz('tick');
        settle(isMeant !== isOpen);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => settle(isOpen),
    }).panHandlers;
  }, [canSlide, isOpen, setSlide, x]);
  return { x, handlers };
}

const glide = (x: Animated.Value, toValue: number) =>
  Animated.timing(x, { toValue, duration: isMotionReduced() ? 0 : 140, useNativeDriver: false }).start();

type Props = PropsWithChildren<{
  box: BoxControls;
  label: string;
  items: MenuItem[];
  x: Animated.Value;
  /** Takes what room is left on the page. */
  fills?: boolean;
}>;

/** The box, and what can be done with it underneath. All of it can be done in another way too. */
export function SlideOver({ box, label, items, x, fills, children }: Props): ReactNode {
  const [height, setHeight] = useState(0);
  const isPulled = box.slide !== null;
  const { arrange } = box;
  const options = arrange ? [...items, { label: 'Move boxes', onPress: arrange }] : items;
  const run = (item: MenuItem) => {
    box.setSlide(null);
    if (item.inside && box.isClosed) box.onOpen();
    item.onPress();
  };
  return (
    // A closed box is lower than its options.
    <View style={[fills && styles.full, isPulled && { minHeight: height }]}>
      {isPulled && (
        <View style={styles.options} onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
          {options.map((item) => (
            <Button
              key={item.label}
              label={item.label}
              accessibilityLabel={`${item.label}, ${label}`}
              kind="quiet"
              small
              onPress={() => run(item)}
            />
          ))}
        </View>
      )}
      <Animated.View style={[fills && styles.full, { transform: [{ translateX: x }] }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flexGrow: 1 },
  options: { position: 'absolute', top: 0, right: 0, width: optionsWidth - space.md, gap: space.xs },
});
