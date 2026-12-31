/** Small buttons to choose from, in a row that wraps or slides. */

import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewProps } from 'react-native';

import { buzz } from '@/state/haptics';
import { borderWidth, keyDown, keyUp, smallKeyDepth, space, useStyles, useTheme, type Theme } from '@/theme';
import { useHold } from '@/components/page/box-context';
import { Glyph, type WriteIcon } from '@/components/journal/write-choice';

import { AppText } from './app-text';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** One choice out of several, or a switch of its own. */
  role: 'radio' | 'checkbox';
  accessibilityLabel?: string;
  /** The icon of the tab it stands for. */
  icon?: WriteIcon;
  /** Any other small mark before the words. */
  mark?: ReactNode;
  /** One of a few in columns, so it fills its place and keeps its words short of the edges. */
  fills?: boolean;
};

/** A small choice. Shown in reverse when it is on, like the current tab. */
export function Chip({
  label,
  selected,
  onPress,
  role,
  accessibilityLabel = label,
  icon,
  mark,
  fills,
}: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const hold = useHold();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        buzz('pick');
        onPress();
      }}
      onLongPress={hold}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [
        styles.chip,
        fills && styles.fills,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}>
      {icon && <Glyph size={16.5} name={icon} color={colors[selected ? 'onSelected' : 'onSurfaceRaised']} />}
      {mark}
      <AppText
        variant="small"
        numberOfLines={2}
        tone={selected ? 'onSelected' : 'onSurfaceRaised'}
        style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Chips(props: ViewProps) {
  return <View {...props} style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }, props.style]} />;
}

const row = StyleSheet.create({
  // As wide as the window, past the room it keeps around what is in it.
  // Never lower than its chips, or a window that is short on room would cut them off.
  scroller: { marginHorizontal: -12, flexGrow: 0, flexShrink: 0 },
  chips: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: 12,
    paddingBottom: 3,
  },
  withEnd: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: space.sm },
  beside: { flexGrow: 1, flexShrink: 1, flexBasis: 0, marginRight: 0 },
});

/** Chips in one row that scrolls sideways, from one side of the window to the other. */
export function SideChips({
  children,
  end,
  ...props
}: Pick<ViewProps, 'accessibilityRole' | 'children'> & {
  /** A button at the right end that stays in sight while the chips scroll. */
  end?: ReactNode;
}) {
  const chips = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // A tap picks one and leaves the keyboard up.
      keyboardShouldPersistTaps="handled"
      style={[row.scroller, end !== undefined && row.beside]}>
      <View {...props} style={row.chips}>
        {children}
      </View>
    </ScrollView>
  );
  if (end === undefined) return chips;
  return (
    <View style={row.withEnd}>
      {chips}
      {end}
    </View>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors } = theme;
  return StyleSheet.create({
    chip: {
      // A long name wraps inside its box.
      maxWidth: '100%',
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderWidth,
      backgroundColor: colors.surfaceRaised,
      ...keyUp(theme, smallKeyDepth),
    },
    fills: { flexGrow: 1, minHeight: 42, paddingHorizontal: 5, gap: 5 },
    selected: { backgroundColor: colors.selected },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 1 }, { translateY: 1 }],
      ...keyDown(theme, smallKeyDepth),
    },
  });
};
