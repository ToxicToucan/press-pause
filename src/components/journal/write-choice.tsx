/** A button to choose what to add, with a drawing and a few words on what it is for. */

import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { buzz } from '@/state/feel';
import { borderWidth, keyDepth, keyDown, keyUp, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useHold } from '@/components/page/box-context';
import { tabIcons } from '@/components/tabs/tab-icons';

/** On the same 11 by 10 grid as the icons of the tabs. */
export const writeIcons = {
  ...tabIcons,
  todo: 'M1 0h9v1h-9zM1 9h9v1h-9zM1 1h1v8h-1zM9 1h1v8h-1zM7 3h1v2h-1zM6 4h1v2h-1zM5 5h1v2h-1zM4 5h1v2h-1zM3 4h1v2h-1z',
  steps:
    'M0 0h3v3h-3zM5 1h6v1h-6zM0 4h3v1h-3zM0 5h1v1h-1zM2 5h1v1h-1zM0 6h3v1h-3zM5 5h6v1h-6zM0 8h3v2h-3zM5 8h6v1h-6z',
  grip: 'M3 1h2v2h-2zM6 1h2v2h-2zM3 4h2v2h-2zM6 4h2v2h-2zM3 7h2v2h-2zM6 7h2v2h-2z',
  count:
    'M2 1h1v8h-1zM4 1h1v8h-1zM6 1h1v8h-1zM8 1h1v8h-1zM0 6h2v1h-2zM3 5h1v1h-1zM5 4h1v1h-1zM7 4h1v1h-1zM9 3h2v1h-2z',
};
export type WriteIcon = keyof typeof writeIcons;

export const Glyph = ({ name, color, size = 22 }: { name: WriteIcon; color: string; size?: number }) => (
  <Svg width={size} height={(size * 10) / 11} viewBox="0 0 11 10">
    <Path fill={color} d={writeIcons[name]} />
  </Svg>
);

type Props = {
  icon: WriteIcon;
  label: string;
  /** Says in a few words what it is for. */
  about: string;
  /** Set for one that stays on, such as Add steps. */
  selected?: boolean;
  /** Only its drawing, beside the ones that are used more. */
  small?: boolean;
  onPress: () => void;
};

/** A button that says what it is for. Two of them share a row. */
export function WriteChoice({ icon, label, about, selected, small, onPress }: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const hold = useHold();
  const tone = selected ? 'onSelected' : 'onSurfaceRaised';
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      accessibilityHint={about}
      onLongPress={hold}
      onPress={() => {
        buzz('pick');
        onPress();
      }}
      style={({ pressed }) => [
        styles.choice,
        small && styles.small,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}>
      <View style={styles.name}>
        <Glyph name={icon} color={colors[tone]} />
        {!small && (
          <AppText variant="control" tone={tone} style={{ flexShrink: 1 }}>
            {label}
          </AppText>
        )}
      </View>
      {!small && (
        <AppText variant="small" tone={selected ? 'onSelected' : 'textMuted'} style={{ textAlign: 'center' }}>
          {about}
        </AppText>
      )}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    choice: {
      flex: 1,
      minHeight: 64,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: space.xs,
      paddingVertical: space.sm,
      borderWidth,
      backgroundColor: theme.colors.surfaceRaised,
      ...keyUp(theme, keyDepth),
    },
    small: { flexGrow: 0, flexShrink: 0, flexBasis: 48 },
    selected: { backgroundColor: theme.colors.selected },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 2 }, { translateY: 2 }],
      ...keyDown(theme, keyDepth),
    },
    name: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  });
