/** The row with the names of the bookcases, and the button that turns selected games. */

import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { isMotionReduced } from '@/state/haptics';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { CollectionMark } from '@/components/library/collection-mark';
import { useAnimatedNumber } from '@/components/touch/motion';
import { useNameDrop, useNamesSlide } from '@/components/library/drag/drag-area';
import { filterMark } from '@/components/library/status-tag';
import { useSteadyScroll } from '@/components/page/scroll-position';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useWood } from './shelf-boards';

type BookcaseName<Id extends string> = {
  id: Id;
  name: string;
  /** For a collection, which may have none. */
  emoji?: string | null;
};

type Props<Id extends string> = {
  bookcases: BookcaseName<Id>[];
  here: Id;
  onVisit: (id: Id) => void;
  sides: { paddingLeft: number; paddingRight: number };
  /** Stays at the right end while the names scroll. */
  end?: ReactNode;
};

/** The names of the bookcases in one row that stays on top, so another one is always one tap away. */
export function BookcaseNames<Id extends string>({ bookcases, here, onVisit, sides, end }: Props<Id>) {
  const { colors } = useTheme();
  const wood = useWood();
  const row = useRef<ScrollViewInstance>(null);
  const frame = useRef<ViewInstance>(null);
  const scrolled = useSteadyScroll('x');
  const long = useRef(0);
  const [room, setRoom] = useState(0);
  const [places, setPlaces] = useState<ReadonlyMap<string, { x: number; width: number }>>(new Map());
  // Each name tells where it is once it is drawn, because only then is it known how wide its words are.
  const place = places.get(here);
  // The one that is open is in sight, with a part of the next one beside it.
  useEffect(() => {
    if (place && room)
      row.current?.scrollTo({ x: Math.max(0, place.x - (room - place.width) / 2), animated: true });
  }, [place, room]);
  // While a game is dragged against the edge, the row slides along to show the bookcases that are out of
  // sight. It says false when there is nothing further that way.
  useNamesSlide(
    () => frame.current,
    (distance) => {
      const [was, last] = [scrolled.current, Math.max(0, long.current - room)];
      const by = Math.min(last, Math.max(0, was + distance)) - was;
      if (Math.abs(by) < 1) return false;
      row.current?.scrollTo({ x: scrolled.by(by), animated: false });
      return true;
    },
  );
  return (
    <View
      ref={frame}
      collapsable={false}
      style={[styles.frame, { borderColor: colors.line, backgroundColor: colors.surfaceRaised }]}>
      <ScrollView
        ref={row}
        horizontal
        style={styles.names}
        showsHorizontalScrollIndicator={false}
        scrollsToTop={false}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => scrolled.seen(nativeEvent)}
        onContentSizeChange={(width) => (long.current = width)}
        accessibilityRole="tablist"
        onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}
        contentContainerStyle={{
          paddingLeft: sides.paddingLeft - space.lg,
          paddingRight: sides.paddingRight - space.lg,
        }}>
        {bookcases.map(({ id, name, emoji }) => {
          const isHere = id === here;
          const mark = emoji === undefined ? filterMark(id) : <CollectionMark emoji={emoji} size={22} />;
          return (
            <NamePlace
              key={id}
              id={id}
              onPlace={(x, width) => setPlaces((all) => new Map(all).set(id, { x, width }))}>
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel={name}
                accessibilityState={{ selected: isHere }}
                accessibilityHint={isHere ? undefined : 'Shows this bookcase'}
                onPress={() => !isHere && onVisit(id)}
                style={({ pressed }) => [
                  styles.name,
                  { borderColor: colors.line },
                  isHere && { backgroundColor: wood.front, boxShadow: `inset 0 -4px 0 ${wood.light}` },
                  pressed && styles.pressed,
                ]}>
                {mark}
                <AppText
                  variant="control"
                  maxFontSizeMultiplier={1.4}
                  numberOfLines={1}
                  style={{ color: isHere ? '#ffffff' : colors.onSurfaceRaised }}>
                  {name}
                </AppText>
              </Pressable>
            </NamePlace>
          );
        })}
      </ScrollView>
      {end}
    </View>
  );
}

/** Lights up while a game is held over it. */
function NamePlace({
  id,
  onPlace,
  children,
}: PropsWithChildren<{ id: string; onPlace: (x: number, width: number) => void }>) {
  const { colors } = useTheme();
  const { place, isOver } = useNameDrop(id);
  return (
    <View
      ref={place}
      collapsable={false}
      onLayout={({ nativeEvent: { layout } }) => onPlace(layout.x, layout.width)}>
      {children}
      {isOver && (
        <View
          testID="drop-name"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderWidth: 3, borderColor: colors.accent }]}
        />
      )}
    </View>
  );
}

/** Comes up once a game is selected, and turns all of the selected ones on their shelves. */
export function TurnPicked({ count, onPress }: { count: number; onPress: () => void }) {
  const { colors } = useTheme();
  const [size] = useState(() => (isMotionReduced() ? 1 : 0.4));
  const pop = useAnimatedNumber(size);
  useEffect(() => {
    const spring = Animated.spring(pop, {
      toValue: 1,
      stiffness: 420,
      damping: 16,
      mass: 1,
      useNativeDriver: true,
    });
    spring.start();
    return () => spring.stop();
  }, [pop]);
  const label = count === 1 ? 'Turn the selected game' : `Turn ${count} selected games`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Cover, spine or lying down"
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.turn,
        { borderColor: colors.line, backgroundColor: colors.surfaceRaised },
        pressed && styles.pressed,
      ]}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <TabGlyph name="turn" color={colors.onSurfaceRaised} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  turn: {
    width: 52,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: borderWidth,
  },
  names: { flex: 1 },
  frame: { flexDirection: 'row', borderTopWidth: borderWidth, borderBottomWidth: borderWidth },
  name: {
    minHeight: 44,
    maxWidth: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 14,
    borderRightWidth: borderWidth,
  },
  pressed: { opacity: 0.6 },
});
