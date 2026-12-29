/** Where a view is on the screen. */

import type { ViewInstance } from 'react-native';

export type Rect = { x: number; y: number; width: number; height: number };

/** Where a view is in the window. Null while it isn't on the screen, and in tests, where nothing has a size. */
export function rectOf(view: ViewInstance | null | undefined): Rect | null {
  const rect = view?.getBoundingClientRect?.();
  return rect && rect.width > 0 ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
}
