import { createContext, use } from 'react';

import type { MenuItem } from './menu';

export type BoxControls = {
  isClosed: boolean;
  onOpen: () => void;
  /** `items` are what only this box can do. They come first. */
  openMenu: (title: string, items: MenuItem[]) => void;
};

/** Read by the panel inside a box, so holding it opens the box's menu. */
export const BoxContext = createContext<BoxControls | null>(null);
export const useBox = () => use(BoxContext);

/**
 * Opens the menu of the box around it. A button takes the touch from its box, and without
 * this it would do its own thing after a long hold. Give it to `onLongPress`.
 */
export const HoldContext = createContext<(() => void) | undefined>(undefined);
export const useHold = () => use(HoldContext);
