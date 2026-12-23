import { createContext, use } from 'react';
import { Text, type TextProps } from 'react-native';

import { useTheme, type Theme } from '@/theme';

type Props = TextProps & { variant?: keyof Theme['type']; tone?: keyof Theme['colors']; bold?: boolean };

/** Windows set this, because text on the desktop itself can need another color. */
export const InsideWindow = createContext(false);

const onBackground = { text: 'onBackground', textMuted: 'onBackgroundMuted' } as const;

const headings: readonly string[] = ['screenTitle', 'cardTitle', 'label'];

/** Text follows the phone's text size. Characters the font lacks, such as Japanese, use the system font. */
export function AppText({ variant = 'body', tone, bold, style, ...rest }: Props) {
  const { colors, type, boldFont } = useTheme();
  const inside = use(InsideWindow);
  const wanted = tone ?? (variant === 'small' && !bold ? 'textMuted' : 'text');
  const color = !inside && (wanted === 'text' || wanted === 'textMuted') ? onBackground[wanted] : wanted;
  return (
    <Text
      accessibilityRole={headings.includes(variant) ? 'header' : undefined}
      // Already big, and any bigger breaks words in the middle.
      maxFontSizeMultiplier={variant === 'screenTitle' ? 1.4 : undefined}
      {...rest}
      style={[type[variant], { color: colors[color] }, bold && boldFont && { fontFamily: boldFont }, style]}
    />
  );
}
