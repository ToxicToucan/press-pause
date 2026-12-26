import { createContext, use, useEffect, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import type { DropSpot } from '@/domain/boxes';

import { useArranging, type Arranger } from './arrange';

/** The page something is on, for lists in it that can be reordered. */
export type PageScrollControls = {
  scroller: RefObject<ScrollViewInstance | null>;
  /** How far it is scrolled. */
  place: () => number;
  /** Where the page starts, to measure how far down something on it is. */
  start?: RefObject<ViewInstance | null>;
  /** Keeps it still while something on it is dragged. */
  lock: (locked: boolean) => void;
};

export const PageScroll = createContext<PageScrollControls | null>(null);

const nowhere: PageScrollControls = { scroller: { current: null }, place: () => 0, lock: () => undefined };

/** Moving the lines of a list by holding and dragging, on any page. Each line goes in a `Slot`. */
export function useLines(order: string, onDrop: (id: string, spot: DropSpot) => boolean): Arranger {
  const { scroller, place, lock } = use(PageScroll) ?? nowhere;
  const arranger = useArranging({ scroller, place, what: 'lines', order, onDrop });
  const { isLocked } = arranger;
  useEffect(() => {
    if (!isLocked) return;
    lock(true);
    return () => lock(false);
  }, [isLocked, lock]);
  return arranger;
}
