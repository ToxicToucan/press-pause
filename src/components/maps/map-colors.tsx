/** Says what each color in a map's picture means. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { nameFloor, sayFloor } from '@/domain/maps/floors';
import type { ColorTag } from '@/domain/maps/map-colors';
import type { ReadColor } from '@/domain/maps/map-reader';
import { buzz } from '@/state/haptics';
import { borderWidth, keyDown, keyUp, smallKeyDepth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';

const nameTag = (tag: ColorTag) => {
  if (tag === 'door') return 'Doors';
  if (tag === 'out') return 'Leave out';
  return tag.length === 1 ? sayFloor(tag[0]) : `Floors ${tag.map(nameFloor).join(' and ')}`;
};

/** The same in as few letters as fit under a small square. */
const shortTag = (tag: ColorTag) => {
  if (tag === 'door') return 'Doors';
  if (tag === 'out') return 'Out';
  return tag.length === 1 ? sayFloor(tag[0]) : tag.map(nameFloor).join(' + ');
};

const isSame = (a: ColorTag, b: ColorTag) => String(a) === String(b);

/** One floor more than the map has so far, and two floors that lie over each other. */
function choicesFor(colors: ReadColor[]): ColorTag[] {
  const highest = Math.max(1, ...colors.flatMap(({ tag }) => (Array.isArray(tag) ? tag : [])));
  const floors = Array.from({ length: Math.min(9, highest + 1) }, (_, i) => i + 1);
  const pairs = floors.slice(1, Math.max(2, highest)).map((floor) => [floor - 1, floor]);
  return [...floors.map((floor) => [floor]), ...pairs, 'door', 'out'];
}

type Props = { colors: ReadColor[]; onTag: (index: number, tag: ColorTag) => void };

/** The main colors of a map, and what each one stands for. */
export function MapColors({ colors, onTag }: Props) {
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState<number | null>(null);
  const picked = colors.find(({ index }) => index === open);
  return (
    <View style={styles.all}>
      <AppText variant="small">
        {picked ? `What is the ${picked.name} one?` : 'Colors on the map. Tap one to say what it is.'}
      </AppText>
      <View style={styles.row}>
        {colors.map(({ index, hex, name, tag }) => (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${nameTag(tag)}`}
            accessibilityState={{ expanded: index === open }}
            onPress={() => {
              buzz('pick');
              setOpen(index === open ? null : index);
            }}
            style={({ pressed }) => [styles.key, index === open && styles.open, pressed && styles.pressed]}>
            <View style={[styles.color, { backgroundColor: hex }, tag === 'out' && styles.out]} />
            <AppText variant="small" tone={index === open ? 'onSelected' : 'onSurfaceRaised'}>
              {shortTag(tag)}
            </AppText>
          </Pressable>
        ))}
      </View>
      {picked && (
        <Chips accessibilityRole="radiogroup">
          {choicesFor(colors).map((tag) => (
            <Chip
              key={String(tag)}
              role="radio"
              label={nameTag(tag)}
              selected={isSame(tag, picked.tag)}
              onPress={() => onTag(picked.index, tag)}
            />
          ))}
        </Chips>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors } = theme;
  return StyleSheet.create({
    all: { gap: space.sm },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    key: {
      width: 70,
      minHeight: 46,
      padding: 5,
      gap: 3,
      alignItems: 'center',
      borderWidth,
      backgroundColor: colors.surfaceRaised,
      ...keyUp(theme, smallKeyDepth),
    },
    open: { backgroundColor: colors.selected },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 1 }, { translateY: 1 }],
      ...keyDown(theme, smallKeyDepth),
    },
    color: { alignSelf: 'stretch', height: 22, borderWidth, borderColor: colors.line },
    // Only a thin strip of a color that isn't used.
    out: { height: 8, marginVertical: 7 },
  });
};
