/** Words a little larger than elsewhere, to read beside the TV. */

import type { ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';

import { AppText } from '@/components/ui/app-text';

/** Sizes the pixel font is sharp at. */
const sizes = { usual: 20, large: 24, largest: 32 } as const;

/** Few words are large, and many are only a little larger than usual, so they still fit. */
export const sizeFor = (letters: number, most: keyof typeof sizes = 'largest') =>
  Math.min(sizes[most], letters <= 40 ? sizes.largest : letters <= 110 ? sizes.large : sizes.usual);

type Props = Omit<ComponentProps<typeof AppText>, 'children'> & {
  children: string;
  /** The largest it may be. */
  most?: keyof typeof sizes;
};

export function LargeText({ children, most, style, ...rest }: Props) {
  // A player who has larger text on the whole phone gets it here too, up to where words would break.
  const grown = useWindowDimensions().fontScale;
  const size = sizeFor(children.length * Math.max(1, grown), most);
  return (
    <AppText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[{ fontSize: size, lineHeight: Math.round(size * 1.25) }, style]}>
      {children}
    </AppText>
  );
}
