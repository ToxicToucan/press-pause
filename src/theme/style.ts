/** Each weight is its own font file, so never combine these with fontWeight. */
export const fonts = {
  /** Titles, buttons and tabs. */
  title: 'DepartureMono_400Regular',
  /** Everything else, unless the player asks for text that is easier to read. */
  pixel: 'FusionPixel12_Regular',
  easy: 'IBMPlexMono_400Regular',
  easyBold: 'IBMPlexMono_600SemiBold',
  /** Made from the pixel font by scripts/slanted-font.py. */
  pixelItalic: 'SlantPixel12_Regular',
  easyItalic: 'IBMPlexMono_400Regular_Italic',
} as const;

/** Departure Mono is a pixel font, sharpest at multiples of 11 and half steps. */
const titles = {
  screenTitle: { fontFamily: fonts.title, fontSize: 33, lineHeight: 38 },
  cardTitle: { fontFamily: fonts.title, fontSize: 22, lineHeight: 28 },
  label: { fontFamily: fonts.title, fontSize: 16.5, lineHeight: 22 },
  control: { fontFamily: fonts.title, fontSize: 16.5, lineHeight: 22 },
} as const;

type TextStyle = { fontFamily: string; fontSize: number; lineHeight: number };

export type TextStyles = {
  type: Record<keyof typeof titles | 'body' | 'small', TextStyle>;
  /** Null when the font has no bold. Then the full text color sets it apart. */
  boldFont: string | null;
  italicFont: string;
  /** What is typed in a large field, such as a game's title. */
  largeInput: number;
  /** Titles under covers. */
  caption: TextStyle;
  /** A little more than an average letter in `caption`. */
  letterWidth: number;
};

/**
 * Fusion Pixel is drawn on a 12 pixel grid. On an iPhone every pixel is sharp at 16 and 20, and
 * never at 13, 14 or 15. So small text is 16 too, and only its color sets it apart.
 */
export const pixelText: TextStyles = {
  type: {
    ...titles,
    body: { fontFamily: fonts.pixel, fontSize: 16, lineHeight: 23 },
    small: { fontFamily: fonts.pixel, fontSize: 16, lineHeight: 20 },
  },
  boldFont: null,
  italicFont: fonts.pixelItalic,
  largeInput: 20,
  caption: { fontFamily: fonts.pixel, fontSize: 16, lineHeight: 20 },
  letterWidth: 8,
};

export const easyText: TextStyles = {
  type: {
    ...titles,
    body: { fontFamily: fonts.easy, fontSize: 15, lineHeight: 22 },
    small: { fontFamily: fonts.easy, fontSize: 13, lineHeight: 19 },
  },
  boldFont: fonts.easyBold,
  italicFont: fonts.easyItalic,
  largeInput: 19,
  caption: { fontFamily: fonts.easyBold, fontSize: 14, lineHeight: 18 },
  letterWidth: 8.5,
};

export const space = { xs: 4, sm: 8, md: 14, lg: 20, xl: 32 } as const;

export const borderWidth = 2;
export const shadowOffset = 3;
/** For themes with heavy lines. */
export const heavyBorder = 3;
export const heavyShadow = 5;
/** How far a button sits above its shadow, in themes that give it one. */
export const keyDepth = 3;
export const smallKeyDepth = 2;
