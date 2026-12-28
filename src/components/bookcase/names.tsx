import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '../app-text';
import { CollectionMark } from '../collection-mark';
import { filterMark } from '../status-tag';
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
};

/** The names of the bookcases in one row that stays on top, so another one is always one tap away. */
export function BookcaseNames<Id extends string>({ bookcases, here, onVisit, sides }: Props<Id>) {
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
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderTopWidth: borderWidth, borderBottomWidth: borderWidth },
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
