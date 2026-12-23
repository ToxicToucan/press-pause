import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';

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
};

/** A small choice. Shown in reverse when it is on, like the current tab. */
export function Chip({ label, selected, onPress, role, accessibilityLabel = label }: Props) {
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
      <AppText variant="small" numberOfLines={2} tone={selected ? 'onSelected' : 'onSurfaceRaised'}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Chips(props: ViewProps) {
  return <View {...props} style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }, props.style]} />;
}

const makeStyles = (theme: Theme) => {
  const { colors } = theme;
  return StyleSheet.create({
    chip: {
      // A long name wraps inside its box.
      maxWidth: '100%',
      minHeight: 38,
      justifyContent: 'center',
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
