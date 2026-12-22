/** Each weight is its own font file, so never combine these with fontWeight. */
export const fonts = {
  /** Titles, buttons and tabs. */
  title: 'DepartureMono_400Regular',
  regular: 'IBMPlexSans_400Regular',
  bold: 'IBMPlexSans_600SemiBold',
} as const;

/** Departure Mono is a pixel font, sharpest at multiples of 11 and half steps. */
export const type = {
  screenTitle: { fontFamily: fonts.title, fontSize: 33, lineHeight: 38 },
  cardTitle: { fontFamily: fonts.title, fontSize: 22, lineHeight: 28 },
  label: { fontFamily: fonts.title, fontSize: 16.5, lineHeight: 22 },
  control: { fontFamily: fonts.title, fontSize: 16.5, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
} as const;

export const space = { xs: 4, sm: 8, md: 14, lg: 20, xl: 32 } as const;

export const borderWidth = 2;
export const shadowOffset = 3;
