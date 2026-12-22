import { StyleSheet, Text, type TextProps } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/theme';

type Variant = 'screenTitle' | 'cardTitle' | 'label' | 'control' | 'body' | 'small';

type Props = TextProps & { variant?: Variant; tone?: keyof Theme['colors']; bold?: boolean };

const headings: readonly Variant[] = ['screenTitle', 'cardTitle', 'label'];

/** Text follows the phone's text size. Characters the font lacks, such as Japanese, use the system font. */
export function AppText({ variant = 'body', tone, bold, style, ...rest }: Props) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Text
      accessibilityRole={headings.includes(variant) ? 'header' : undefined}
      {...rest}
      style={[styles[variant], bold && styles.bold, tone && { color: colors[tone] }, style]}
    />
  );
}

const makeStyles = ({ colors, fonts, type }: Theme) => {
  const title = { fontFamily: fonts.title, color: colors.text };
  return StyleSheet.create({
    screenTitle: { ...title, ...type.screenTitle },
    cardTitle: { ...title, ...type.cardTitle },
    label: { ...title, ...type.label },
    control: { ...title, ...type.control },
    body: { fontSize: 15, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
    small: { fontSize: 13, lineHeight: 19, fontFamily: fonts.regular, color: colors.textMuted },
    bold: { fontFamily: fonts.bold },
  });
};
