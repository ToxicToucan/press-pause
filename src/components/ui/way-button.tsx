/** A large button with a line under it that says what it does, for a choice between a few ways. */

import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { borderWidth, keyDepth, keyDown, keyUp, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';
import { tabIcons } from '@/components/tabs/tab-icons';

/** On the same 11 by 10 grid as the icons of the tabs. */
export const icons = {
  search: tabIcons.search,
  pen: 'M8 0h2v1h1v2h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-4v-4h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1z',
  photo: 'M0 1h11v8h-11zM1 2v5h2v-2h2v2h1v-3h2v2h2v-4z',
  camera: 'M4 1h3v1h4v7h-11v-7h4zM4 4v3h3v-3z',
  paste: 'M3 0h5v2h2v8h-9v-8h2zM3 4v1h5v-1zM3 6v1h5v-1z',
};

type Props = {
  icon: keyof typeof icons;
  label: string;
  /** What happens, in a few words. */
  about: string;
  accessibilityLabel?: string;
  /** The one to start with. */
  isMain?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** A large button with a line that says what it does, for a choice between a few ways. */
export function WayButton({
  icon,
  label,
  about,
  accessibilityLabel = label,
  isMain,
  disabled,
  onPress,
}: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const tone = isMain ? 'onAccent' : 'onSurfaceRaised';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={about}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, isMain && styles.main, pressed && styles.pressed]}>
      <Svg width={22} height={20} viewBox="0 0 11 10">
        <Path fill={colors[tone]} fillRule="evenodd" d={icons[icon]} />
      </Svg>
      <View style={styles.words}>
        <AppText variant="control" tone={tone}>
          {label}
        </AppText>
        <AppText variant="small" tone={tone}>
          {about}
        </AppText>
      </View>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderWidth,
      backgroundColor: theme.colors.surfaceRaised,
      ...keyUp(theme, keyDepth),
    },
    main: { backgroundColor: theme.colors.accent },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 2 }, { translateY: 2 }],
      ...keyDown(theme, keyDepth),
    },
    words: { flex: 1 },
  });
