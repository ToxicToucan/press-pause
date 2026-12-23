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
