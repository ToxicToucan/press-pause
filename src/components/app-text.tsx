import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, fonts } from '@/theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'caption' | 'words';

type Props = TextProps & { variant?: Variant; tone?: keyof typeof colors };

/** Use `words` for anything the player wrote. Text follows the phone's text size. */
export function AppText({ variant = 'body', tone, style, ...rest }: Props) {
  const isHeading = variant === 'display' || variant === 'title' || variant === 'heading';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      {...rest}
      style={[styles.base, styles[variant], tone && { color: colors[tone] }, style]}
    />
  );
}

const styles = StyleSheet.create({
  base: { color: colors.text, fontFamily: fonts.sans },
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3 },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.textMuted },
  body: { fontSize: 17, lineHeight: 24 },
  caption: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  words: { fontSize: 20, lineHeight: 27, fontFamily: fonts.serif },
});
