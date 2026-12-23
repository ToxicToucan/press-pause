import { createContext, use } from 'react';
import { Text, type TextProps } from 'react-native';

import { useTheme, type Theme } from '@/theme';
import { toneFor } from '@/theme/tone';

type Props = TextProps & { variant?: keyof Theme['type']; tone?: keyof Theme['colors']; bold?: boolean };

/** Windows set this, because text on the desktop itself can need another color. */
export const InsideWindow = createContext(false);

const headings: readonly string[] = ['screenTitle', 'cardTitle', 'label'];

/** Text follows the phone's text size. Characters the font lacks, such as Japanese, use the system font. */
export function AppText({ variant = 'body', tone, bold, style, ...rest }: Props) {
  const { colors, type, boldFont, bevel } = useTheme();
  const inside = use(InsideWindow);
  const wanted = tone ?? (variant === 'small' && !bold ? 'textMuted' : 'text');
  return (
    <Text
      accessibilityRole={headings.includes(variant) ? 'header' : undefined}
      // Already big, and any bigger breaks words in the middle.
      maxFontSizeMultiplier={variant === 'screenTitle' ? 1.4 : undefined}
      {...rest}
      style={[
        type[variant],
        { color: colors[toneFor(wanted, { inside, bevel })] },
        bold && boldFont && { fontFamily: boldFont },
        style,
      ]}
    />
  );
}
