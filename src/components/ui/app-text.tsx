/** All text in the app is an `AppText`, so its font, size and color come from one place. */

import { createContext, use, type Ref } from 'react';
import { Text, type TextInstance, type TextProps } from 'react-native';

import { useTheme, type Theme } from '@/theme';
import { toneFor } from '@/theme/tone';

type Props = TextProps & {
  ref?: Ref<TextInstance>;
  variant?: keyof Theme['type'];
  tone?: keyof Theme['colors'];
  bold?: boolean;
};

/** Windows set this, because text on the desktop itself can need another color. */
export const InsideWindow = createContext(false);

const headings: readonly string[] = ['screenTitle', 'cardTitle', 'label'];

/** Facts are joined with dots. When they wrap, the dot stays at the end of its line. */
const keepDots = (text: string) => text.replaceAll(' · ', '\u00a0· ');

/** "7 weeks ago" and "11 h 47 min" move to the next line whole. */
const keepTimes = (text: string) =>
  text.replace(/\b\d+ (?:(?:days?|weeks?|months?|years?) ago|h(?: \d+ min)?|min)\b/g, (time) =>
    time.replaceAll(' ', '\u00a0'),
  );

/** Text follows the phone's text size. Characters the font lacks, such as Japanese, use the system font. */
export function AppText({ variant = 'body', tone, bold, style, children, ...rest }: Props) {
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
      ]}>
      {typeof children === 'string' ? keepTimes(keepDots(children)) : children}
    </Text>
  );
}
