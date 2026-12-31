/** Lets lists inside a page be reordered while that page holds still. */

import { createContext, use, useEffect, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import type { DropSpot } from '@/domain/basics/boxes';

import { useArranging, type Arranger } from '@/components/touch/arrange';
import type { Bin, Binning } from '@/components/touch/trash-bin';

/** The page something is on, for lists in it that can be reordered. */
type PageScrollControls = {
  scroller: RefObject<ScrollViewInstance | null>;
  /** How far it is scrolled. */
  place: () => number;
  /** Where the page starts, to measure how far down something on it is. */
  start?: RefObject<ViewInstance | null>;
  /** Keeps it still while something on it is dragged. */
  lock: (locked: boolean) => void;
  /** Leaves this much room under the page, while the keys cover its end. */
  makeRoom?: (room: number) => void;
  /** The trash bin it draws. */
  bin?: Bin;
};

export const PageScroll = createContext<PageScrollControls | null>(null);

const nowhere: PageScrollControls = { scroller: { current: null }, place: () => 0, lock: () => undefined };

/** Moving the lines of a list by holding and dragging, on any page. Each line goes in an `ArrangeSlot`. */
export function useReorderLines(
  order: string,
  onDrop: (id: string, spot: DropSpot) => boolean,
  toBin?: (id: string) => Binning | null,
): Arranger {
  const { scroller, place, lock, bin } = use(PageScroll) ?? nowhere;
  const arranger = useArranging({ scroller, place, what: 'lines', order, onDrop, toBin, bin });
  const { isLocked } = arranger;
  useEffect(() => {
    if (!isLocked) return;
    lock(true);
    return () => lock(false);
  }, [isLocked, lock]);
  return arranger;
}
