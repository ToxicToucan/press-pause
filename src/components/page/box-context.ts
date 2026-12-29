/** What a box tells the things inside it, such as whether something there is held. */

import { createContext, use } from 'react';

import type { MenuItem } from '@/components/ui/menu';

export type Slide = 'open' | 'moving' | null;

export type BoxControls = {
  isClosed: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** This is the only box on the page, at full size. */
  isFull: boolean;
  /** Takes the room that is left on the page. */
  fills?: boolean;
  /** Left out where the box can't fill the page. */
  onFull?: (full: boolean) => void;
  isHidden?: boolean;
  /** Takes the box called `title` off the page, or brings it back. Left out where it always shows. */
  onHide?: (title: string) => void;
  /** Off the page means in its More box. */
  hasMore?: boolean;
  /** Up, down or to the top, for VoiceOver. */
  moves: MenuItem[];
  isArranging: boolean;
  /** Under the finger. */
  isHeld?: boolean;
  /** Pulled to the left, with its options showing, or on its way. */
  slide: Slide;
  setSlide: (next: Slide) => void;
  /**
   * Lets every box on the page be moved, until the player is done. Left out on a page where nothing moves.
   */
  arrange?: () => void;
  /** This one is held: it can be dragged at once, and holding it still is `onStay`. */
  lift?: (onStay: () => void) => void;
};

/** Read by the panel inside a box, so holding it lifts it. */
export const BoxContext = createContext<BoxControls | null>(null);
export const useBox = () => use(BoxContext);

/**
 * Lifts the box when something inside it is held. A button takes the touch from its box, and without
 * this it would do its own thing after a long hold. Give it to `onLongPress`.
 */
export const HoldContext = createContext<(() => void) | undefined>(undefined);
export const useHold = () => use(HoldContext);
