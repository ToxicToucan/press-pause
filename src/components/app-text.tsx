import { Text, type TextProps } from 'react-native';

import { fonts, type, useTheme, type Theme } from '@/theme';

type Props = TextProps & { variant?: keyof typeof type; tone?: keyof Theme['colors']; bold?: boolean };

const headings: readonly string[] = ['screenTitle', 'cardTitle', 'label'];

/** Text follows the phone's text size. Characters the font lacks, such as Japanese, use the system font. */
export function AppText({ variant = 'body', tone, bold, style, ...rest }: Props) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole={headings.includes(variant) ? 'header' : undefined}
      {...rest}
      style={[
        type[variant],
        { color: colors[tone ?? (variant === 'small' ? 'textMuted' : 'text')] },
        bold && { fontFamily: fonts.bold },
        style,
      ]}
    />
  );
}
