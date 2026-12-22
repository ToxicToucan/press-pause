import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { borderWidth, edges, space, type, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = Omit<TextInputProps, 'style'> & { label: string; hideLabel?: boolean; large?: boolean };

export function Field({ label, hideLabel, large, ...rest }: Props) {
  const { colors, dark } = useTheme();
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
        {...rest}
        style={[styles.input, large && styles.large]}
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
      ...type.body,
      // A line height pushes typed text off center on iPhone.
      lineHeight: undefined,
      fontSize: 16,
    },
    large: { minHeight: 54, fontSize: 19 },
  });
