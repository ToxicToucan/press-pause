import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { isStill } from '@/state/feel';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '../app-text';
import { CollectionMark } from '../collection-mark';
import { useMovement } from '../feel';
import { filterMark } from '../status-tag';
import { TabGlyph } from '../tab-box';
import { useWood } from './board';

export type BookcaseName<Id extends string> = {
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
  const [room, setRoom] = useState(0);
  const [places, setPlaces] = useState<ReadonlyMap<string, { x: number; width: number }>>(new Map());
  const place = places.get(here);
  // The one that is open is in sight, with a part of the next one beside it.
  useEffect(() => {
    if (place && room) row.current?.scrollTo({ x: Math.max(0, place.x - (room - place.width) / 2), animated: true });
  }, [place, room]);
  return (
    <View style={[styles.frame, { borderColor: colors.line, backgroundColor: colors.surfaceRaised }]}>
      <ScrollView
        ref={row}
        horizontal
        style={styles.names}
        showsHorizontalScrollIndicator={false}
        scrollsToTop={false}
        accessibilityRole="tablist"
        onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}
        contentContainerStyle={{ paddingLeft: sides.paddingLeft - space.lg, paddingRight: sides.paddingRight - space.lg }}>
        {bookcases.map(({ id, name, emoji }) => {
          const isHere = id === here;
          const mark = emoji === undefined ? filterMark(id) : <CollectionMark emoji={emoji} size={22} />;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={name}
              accessibilityState={{ selected: isHere }}
              accessibilityHint={isHere ? undefined : 'Shows this bookcase'}
              onPress={() => !isHere && onVisit(id)}
              onLayout={({ nativeEvent: { layout } }) =>
                setPlaces((all) => new Map(all).set(id, { x: layout.x, width: layout.width }))
              }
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
          );
        })}
      </ScrollView>
      {end}
    </View>
  );
}

/** Comes up once a game is selected, and turns all of the selected ones on their shelves. */
export function TurnPicked({ count, onPress }: { count: number; onPress: () => void }) {
  const { colors } = useTheme();
  const [size] = useState(() => (isStill() ? 1 : 0.4));
  const pop = useMovement(size);
  useEffect(() => {
    const spring = Animated.spring(pop, { toValue: 1, stiffness: 420, damping: 16, mass: 1, useNativeDriver: true });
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
  turn: { width: 52, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderLeftWidth: borderWidth },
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
