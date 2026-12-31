/**
 * What a hand on the sheet means. One finger draws and two move the sheet. Once there is a pencil it
 * draws, and fingers and the hand that rests on the screen only move the sheet.
 */

import { useRef } from 'react';
import type { GestureResponderEvent, NativeSyntheticEvent } from 'react-native';

import { readFingers } from '@/components/touch/fingers';
import { moveSheet, toSheet, type SheetView } from '@/domain/sketch/view';

import type { PencilTouch } from './pencil-view';

type Point = { x: number; y: number };

/** Gets spots on the sheet, not on the screen. */
export type Tip = {
  begin: (at: Point) => void;
  move: (at: Point) => void;
  end: () => void;
  /** It wasn't meant to draw after all. */
  drop: () => void;
};

/** A Pencil also comes in as a finger, which can be a little later. */
const echo = 300;

type Hand = {
  does: 'draw' | 'move' | 'nothing';
  /** Where they were when the sheet began to move with them. */
  from: ReturnType<typeof readFingers>;
  view: SheetView;
};

type Options = {
  view: SheetView;
  onView: (view: SheetView) => void;
  fingersDraw: boolean;
  /** Where the sheet starts on the screen. */
  corner: () => Point;
  tip: Tip;
  /** An Apple Pencil touched the sheet. */
  onPencil: () => void;
};

/**
 * Tells drawing from moving the sheet. The Pencil always draws. A finger draws when that is turned on, and
 * two fingers always move the sheet.
 */
export function useHand({ view, onView, fingersDraw, corner, tip, onPencil }: Options) {
  const hand = useRef<Hand | null>(null);
  const pencil = useRef({ isDown: false, last: -Infinity });

  const onSheet = ({ x, y }: Point) => {
    const { x: left, y: top } = corner();
    return toSheet(view, { x: x - left, y: y - top });
  };
  const lift = (isDone: boolean) => {
    if (hand.current?.does === 'draw') (isDone ? tip.end : tip.drop)();
    hand.current = null;
  };

  // Right after the Pencil, touches are ignored, because the side of a hand that rests on the screen is one
  // too.
  function begin(event: GestureResponderEvent) {
    if (event.nativeEvent.touches.length === 0) return;
    const from = readFingers(event);
    const { isDown, last } = pencil.current;
    if (isDown || Date.now() - last < echo) {
      hand.current = { does: 'nothing', from, view };
      return;
    }
    const draws = from.count === 1 && fingersDraw;
    if (hand.current?.does === 'draw') tip.drop();
    hand.current = { does: draws ? 'draw' : 'move', from, view };
    if (draws) tip.begin(onSheet(from));
  }

  function move(event: GestureResponderEvent) {
    const now = hand.current;
    if (!now || now.does === 'nothing' || event.nativeEvent.touches.length === 0) return;
    const fingers = readFingers(event);
    if (fingers.count !== now.from.count) {
      // Another finger came, so this was the start of a pinch. One that went leaves the sheet in hand.
      if (now.does === 'draw') tip.drop();
      hand.current = { does: 'move', from: fingers, view };
      return;
    }
    if (now.does === 'draw') return tip.move(onSheet(fingers));
    const { x: left, y: top } = corner();
    const scale = now.from.apart > 0 && fingers.apart > 0 ? fingers.apart / now.from.apart : 1;
    onView(
      moveSheet(
        now.view,
        { x: now.from.x - left, y: now.from.y - top },
        { x: fingers.x - left, y: fingers.y - top },
        scale,
      ),
    );
  }

  // The Pencil has a way of its own into the app, with more points each second than a finger, so its lines
  // are smoother.
  function followPencil({ nativeEvent: { phase, points } }: NativeSyntheticEvent<PencilTouch>) {
    if (phase === 'down') {
      lift(false);
      pencil.current.isDown = true;
      onPencil();
    } else if (!pencil.current.isDown) return;
    for (let i = 0; i < points.length; i += 2) {
      const at = toSheet(view, { x: points[i], y: points[i + 1] });
      if (phase === 'down' && i === 0) tip.begin(at);
      else tip.move(at);
    }
    if (phase === 'down' || phase === 'move') return;
    pencil.current = { isDown: false, last: Date.now() };
    (phase === 'up' ? tip.end : tip.drop)();
  }

  return {
    followPencil,
    touches: {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderTerminationRequest: () => false,
      onResponderGrant: begin,
      onResponderMove: move,
      onResponderRelease: () => lift(true),
      onResponderTerminate: () => lift(false),
    },
  };
}
