/** The wheel of a mouse on the sheet: it moves it, and with Ctrl it zooms. A phone has none. */

import { useEffect, useEffectEvent, type RefObject } from 'react';
import { Platform } from 'react-native';

import { moveSheet, type SheetView } from '@/domain/sketch/view';

/** How far a turn of the wheel zooms. */
const zoomBy = 0.002;

/** The mouse wheel on the PC: it moves the sheet, and zooms while Ctrl is held. */
export function useWheel(area: RefObject<unknown>, view: SheetView, onView: (view: SheetView) => void) {
  const turn = useEffectEvent((event: WheelEvent) => {
    // Otherwise the whole window zooms.
    event.preventDefault();
    const { left, top } = (area.current as HTMLElement).getBoundingClientRect();
    const at = { x: event.clientX - left, y: event.clientY - top };
    if (event.ctrlKey) return onView(moveSheet(view, at, at, Math.exp(-event.deltaY * zoomBy)));
    const [right, down] = event.shiftKey ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
    onView(moveSheet(view, at, { x: at.x - right, y: at.y - down }, 1));
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const stop = new AbortController();
    (area.current as HTMLElement).addEventListener('wheel', (event) => turn(event), {
      passive: false,
      signal: stop.signal,
    });
    return () => stop.abort();
  }, [area]);
}
