/** The wood of the bookcase: its boards, signs and dividers. */

import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { borderWidth, useTheme } from '@/theme';
import { wallOf, woodOf, type Wood } from '@/theme/wood';

import { AppText } from '@/components/ui/app-text';

/** The board games stand on. */
const boardTop = 15;
export const boardFront = 26;
/** From the middle of the board, where boxes stand, to its lower edge. */
export const underBox = boardFront + 8;

export function useWood(): Wood {
  return woodOf(useTheme());
}

/** A few lines are enough to say wood. Every one is on whole points, so it stays sharp. */
const grain = [
  { left: '4%', width: 22, top: 6 },
  { left: '19%', width: 40, top: 14 },
  { left: '33%', width: 10, top: 5 },
  { left: '47%', width: 30, top: 10 },
  { left: '63%', width: 18, top: 16 },
  { left: '74%', width: 46, top: 6 },
  { left: '91%', width: 16, top: 12 },
] as const;

/** The front edge of a board. Its lower line belongs to the heading under it, so that every sign can cover it. */
export function BoardFront({ height = boardFront }: { height?: number }) {
  const wood = useWood();
  return (
    <View style={[styles.front, { height, backgroundColor: wood.front, borderColor: wood.edge }]}>
      {grain.map(({ left, width, top }) => (
        <View
          key={left}
          style={{
            position: 'absolute',
            left,
            width,
            top: Math.min(top, height - 8),
            height: 2,
            backgroundColor: wood.grain,
          }}
        />
      ))}
    </View>
  );
}

/** Behind and under what stands there. The wall has a little of the color of its shelf. */
export function Board({ shelf, children }: PropsWithChildren<{ shelf?: Parameters<typeof wallOf>[2] }>) {
  const theme = useTheme();
  const wood = useWood();
  return (
    <View style={{ backgroundColor: wallOf(theme, wood.wall, shelf) }}>
      <View pointerEvents="none" style={styles.board}>
        <View
          style={{
            height: boardTop,
            backgroundColor: wood.top,
            borderBottomWidth: 2,
            borderColor: wood.light,
          }}
        />
        <BoardFront />
      </View>
      {children}
    </View>
  );
}

/** The name of a shelf on a card, right up against the board above. */
export function Sign({
  mark,
  name,
  count,
  label,
}: {
  mark: ReactNode;
  name: string;
  count: number | null;
  label: string;
}) {
  const wood = useWood();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={label}
      style={[styles.sign, { backgroundColor: wood.paper }]}>
      {mark}
      <AppText
        variant="label"
        accessibilityRole={undefined}
        maxFontSizeMultiplier={1.3}
        numberOfLines={2}
        style={[styles.name, { color: wood.ink }]}>
        {name}
      </AppText>
      {count !== null && (
        <AppText variant="small" maxFontSizeMultiplier={1.3} accessible={false} style={{ color: wood.ink }}>
          {count}
        </AppText>
      )}
    </View>
  );
}

/** Stands between two sections, from board to board, with a name on its front edge. */
export function Divider({ name, height }: { name: string; height: number }) {
  const wood = useWood();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={name}
      style={[styles.divider, { height, backgroundColor: wood.front, borderColor: wood.edge }]}>
      <View style={[styles.flank, { backgroundColor: wood.grain }]} />
      <View
        style={[
          styles.strip,
          {
            backgroundColor: wood.paper,
            width: height - 24,
            left: (22 - (height - 24)) / 2,
            top: (height - 20) / 2,
          },
        ]}>
        <AppText
          variant="small"
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={{ color: wood.ink, textAlign: 'center', lineHeight: 20 }}>
          {name}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  front: { borderTopWidth: 2, overflow: 'hidden' },
  sign: {
    flexShrink: 1,
    marginRight: 'auto',
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 5,
    paddingRight: 9,
    paddingVertical: 3,
    boxShadow: '3px 3px 0 rgba(0, 0, 0, 0.35)',
  },
  name: { flexShrink: 1, fontSize: 16, lineHeight: 19 },
  divider: { width: 30, borderLeftWidth: borderWidth, borderRightWidth: borderWidth },
  flank: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 4 },
  strip: { position: 'absolute', height: 20, transform: [{ rotate: '90deg' }] },
});
