import type { ComponentProps } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = Omit<ComponentProps<typeof TextInput>, 'style'> & {
  label: string;
  hideLabel?: boolean;
  large?: boolean;
  lines?: number;
};

export function Field({ label, hideLabel, large, lines, ...rest }: Props) {
  const { colors, dark, type } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.field}>
      {!hideLabel && <AppText variant="small">{label}</AppText>}
      <TextInput
        accessibilityLabel={label}
        autoCorrect={false}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.accent}
        keyboardAppearance={dark ? 'dark' : 'light'}
        multiline={Boolean(lines)}
        {...rest}
        style={[
          styles.input,
          large && styles.large,
          lines ? { minHeight: lines * type.body.lineHeight + space.md, textAlignVertical: 'top' } : null,
        ]}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    field: { gap: space.xs },
    input: {
      minHeight: 46,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderWidth,
      ...edges(theme, 'sunken', theme.colors.boxLine),
      backgroundColor: theme.colors.box,
      color: theme.colors.text,
      ...theme.type.body,
      // A line height pushes typed text off center on iPhone.
      lineHeight: undefined,
      fontSize: 16,
    },
    large: { minHeight: 54, fontSize: theme.largeInput },
  });
