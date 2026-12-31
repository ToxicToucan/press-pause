/** What the tip of the pen does on the sheet: it draws, marks or rubs out. */

import { useEffect, useRef, useState } from 'react';

import { neatLine, straightLine } from '@/domain/sketch/neat';
import { addPoint, finishLine, rubOut, strokeOf, type Pen, type Stroke } from '@/domain/sketch/sketch';
import { buzz } from '@/state/haptics';

import type { useSketch } from './use-sketch';
import type { Tip } from './use-hand';

export type SketchTool = Pen['tool'] | 'erase';

/** Holding still this long makes a line neat. */
const holds = 450;
/** A finger that holds still moves this much, on the screen. */
const slack = 5;
/** How wide the eraser is to each side, on the screen. */
const eraser = 14;

type Line = { points: number[]; isNeat: boolean; still: { x: number; y: number } };

/**
 * What the tip of the pen does: it draws a line, rubs one out, or makes a line neat when it is held still
 * at the end.
 */
export function useTip(sketch: ReturnType<typeof useSketch>, tool: SketchTool, pen: Pen, zoom: number) {
  /** The line that is being drawn. It is apart from the rest, so a long drawing never slows the pen. */
  const [live, setLive] = useState<Stroke | null>(null);
  const line = useRef<Line | null>(null);
  const rubbed = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const strokeFrom = (points: number[]) =>
    strokeOf({ ...pen, tool: tool === 'erase' ? 'pen' : tool }, points);

  const makeNeat = () => {
    const now = line.current;
    const points = now && !now.isNeat && neatLine(now.points);
    if (!now || !points) return;
    line.current = { ...now, points, isNeat: true };
    buzz('hold');
    setLive(strokeFrom(points));
  };
  const waitForNeat = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(makeNeat, holds);
  };

  /** A fast finger is seen in a few places only, so what is in between goes too. */
  const rubTo = (at: { x: number; y: number }) => {
    const from = rubbed.current ?? at;
    const reach = eraser / zoom;
    const count = Math.max(1, Math.ceil(Math.hypot(at.x - from.x, at.y - from.y) / (reach * 0.7)));
    let next = sketch.now();
    for (let i = 1; i <= count; i++) {
      next = rubOut(
        next,
        from.x + ((at.x - from.x) * i) / count,
        from.y + ((at.y - from.y) * i) / count,
        reach,
      );
    }
    rubbed.current = at;
    if (next !== sketch.now()) sketch.show(next);
  };

  const tip: Tip = {
    begin: (at) => {
      if (tool === 'erase') {
        rubbed.current = null;
        return rubTo(at);
      }
      const points = addPoint([], at.x, at.y, zoom);
      line.current = { points, isNeat: false, still: at };
      setLive(strokeFrom(points));
      if (tool !== 'line') waitForNeat();
    },
    move: (at) => {
      if (tool === 'erase') return rubTo(at);
      const now = line.current;
      if (!now || now.isNeat) return;
      if (tool === 'line') {
        // It stays straight between where it began and the finger, also on the way back.
        const [x, y] = now.points;
        now.points = straightLine(x, y, at.x, at.y);
        return setLive(strokeFrom(now.points));
      }
      const points = addPoint(now.points, at.x, at.y, zoom);
      if (Math.hypot(at.x - now.still.x, at.y - now.still.y) * zoom > slack) {
        now.still = at;
        waitForNeat();
      }
      if (points === now.points) return;
      now.points = points;
      setLive(strokeFrom(points));
    },
    end: () => {
      clearTimeout(timer.current);
      const now = line.current;
      line.current = null;
      setLive(null);
      if (now) {
        const { strokes, ...rest } = sketch.now();
        const points = now.isNeat ? now.points : finishLine(now.points, zoom);
        sketch.show({ ...rest, strokes: [...strokes, strokeFrom(points)] });
      }
      sketch.commit();
    },
    drop: () => {
      clearTimeout(timer.current);
      line.current = null;
      setLive(null);
      sketch.drop();
    },
  };
  return { live, tip };
}
