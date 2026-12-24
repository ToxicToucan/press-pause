import { createContext, use } from 'react';

import type { MenuItem } from './menu';

export type Slide = 'open' | 'moving' | null;

export type BoxControls = {
  isClosed: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** This is the only box on the page, at full size. */
  isFull: boolean;
  /** Left out where the box can't fill the page. */
  onFull?: (full: boolean) => void;
  isHidden?: boolean;
  /** Hides the box called `title`, or brings it back. Left out where it always shows. */
  onHide?: (title: string) => void;
  /** Up, down or to the top, for VoiceOver. */
  moves: MenuItem[];
  isArranging: boolean;
  /** Pulled to the left, with its options showing, or on its way. */
  slide: Slide;
  setSlide: (next: Slide) => void;
  /**
   * Lets every box on the page be moved. `grab` also lifts this one, which is under the finger.
   * Left out on a page where nothing moves.
   */
  arrange?: (grab: boolean) => void;
  /** What holding does there instead. */
  onHold?: () => void;
};

/** Read by the panel inside a box, so holding it lets the boxes be moved. */
export const BoxContext = createContext<BoxControls | null>(null);
export const useBox = () => use(BoxContext);

/**
 * Lets the boxes be moved when something inside one is held. A button takes the touch from its box, and without
 * this it would do its own thing after a long hold. Give it to `onLongPress`.
 */
export const HoldContext = createContext<(() => void) | undefined>(undefined);
export const useHold = () => use(HoldContext);
