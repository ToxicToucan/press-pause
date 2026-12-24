import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewProps } from 'react-native';

import { buzz } from '@/state/feel';
import { borderWidth, keyDown, keyUp, smallKeyDepth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { useHold } from './box-context';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** One choice out of several, or a switch of its own. */
  role: 'radio' | 'checkbox';
  accessibilityLabel?: string;
  /** A small mark before the words. */
  mark?: ReactNode;
};

/** A small choice. Shown in reverse when it is on, like the current tab. */
export function Chip({ label, selected, onPress, role, accessibilityLabel = label, mark }: Props) {
  const styles = useStyles(makeStyles);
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
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}>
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
  scroller: { marginHorizontal: -12, flexGrow: 0 },
  chips: { flexDirection: 'row', gap: space.sm, paddingHorizontal: 12, paddingBottom: 3 },
});

/** Chips in one row that scrolls sideways, from one side of the window to the other. */
export function SideChips({ children, ...props }: Pick<ViewProps, 'accessibilityRole' | 'children'>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // A tap picks one and leaves the keyboard up.
      keyboardShouldPersistTaps="handled"
      style={row.scroller}>
      <View {...props} style={row.chips}>
        {children}
      </View>
    </ScrollView>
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
    selected: { backgroundColor: colors.selected },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 1 }, { translateY: 1 }],
      ...keyDown(theme, smallKeyDepth),
    },
  });
};
