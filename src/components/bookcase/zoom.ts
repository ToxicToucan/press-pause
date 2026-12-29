/** Keeps a box sharp when it is held up close. */

import { createContext, use } from 'react';

import { useTheme } from '@/theme';

/**
 * How much larger than on its shelf a box is laid out. One that is held up close is drawn at the size it is
 * seen, or its letters and its cover would be blurry.
 */
export const BoxZoom = createContext(1);
export const useBoxZoom = () => use(BoxZoom);

/** Small letters on a box, `line` high. Without a size they are the ones of the theme. */
export function useLetters() {
  const zoom = use(BoxZoom);
  const { fontSize } = useTheme().type.small;
  return (line: number, size = fontSize) => ({ fontSize: size * zoom, lineHeight: line * zoom });
}
