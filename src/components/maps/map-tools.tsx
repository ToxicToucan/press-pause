/** What each of those tools does with a finger. */

import { useRef, useState } from 'react';

import {
  cellAt,
  lineTo,
  roomBetween,
  rubOut,
  type Cell,
  type Drawing,
  type DrawTool,
  type Layer,
  type Shape,
} from '@/domain/maps/drawing';
import { stampAt, stamps, withStamp, type StampIcon } from '@/domain/maps/stamps';
import { tidy } from '@/domain/maps/tidy';
import { rubAlong, rubFog, type Fog } from '@/domain/maps/fog';
import { onFloor, putFloor, withFloor } from '@/domain/maps/floors';
import { growDrawing, growPoints, growSpot, roomNeeded, type Growth } from '@/domain/maps/canvas';
import type { Spot } from '@/domain/maps/map';
import { buzz } from '@/state/haptics';

import type { FingerTool } from './map-view';

/**
 * Keeps what the finger does on the screen and saves it each time the finger lifts, so closing the
 * app loses nothing. `back` holds what it was before, for Undo.
 */
function useSteps<T extends object>(start: T, save: (value: T) => Promise<unknown>) {
  const [value, setValue] = useState(start);
  const [back, setBack] = useState<T[]>([]);
  /** The finger is faster than the screen, so what it changes is kept here too. */
  const now = useRef(start);
  const saved = useRef(start);
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const show = (next: T) => {
    now.current = next;
    setValue(next);
  };
  const keep = (next: T) => {
    saved.current = next;
    // One after the other, so an older one never lands on a newer one.
    saving.current = saving.current.then(() => save(next));
  };
  return {
    value,
    begin: (from: T) => {
      saved.current = from;
      show(from);
      setBack([]);
    },
    now: () => now.current,
    show,
    /** The finger lifted. */
    commit: () => {
      const before = saved.current;
      if (before === now.current) return;
      setBack((steps) => [...steps, before]);
      keep(now.current);
    },
    /** Saves in turn, without showing anything yet. */
    queue: (action: () => Promise<unknown>) => {
      saving.current = saving.current.then(action);
    },
    /** What was queued is there. `move` puts the steps before it in the right place too. */
    arrive: (next: T, move: (value: T) => T) => {
      const before = saved.current;
      setBack((steps) => [...steps, before].map(move));
      saved.current = next;
      show(next);
    },
    /** What the finger did since it came down doesn't count. */
    drop: () => show(saved.current),
    undo:
      back.length > 0
        ? () => {
            const before = back[back.length - 1];
            setBack(back.slice(0, -1));
            const from = now.current;
            show(before);
            keep(before);
            return { from, to: before };
          }
        : null,
    /** Everything is in the journal. */
    settled: () => saving.current,
  };
}

/** The room that VoiceOver puts in the middle, in squares to each side. */
const middleRoom = 2;

/** Between two places where a fast finger was seen, in squares. */
const rubStep = 0.6;

type Stroke = { before: Drawing; points: number[]; last: Spot; among: readonly Layer[]; wide: number };

/** `start` is what is on the map when the page opens. `begin` starts over from what is there later. */
export function useDrawTool(
  start: Drawing,
  save: (drawing: Drawing, kind: DrawTool) => Promise<unknown>,
  startsWith: DrawTool,
  /** What can be rubbed out. A layer that doesn't show is left alone. */
  among: readonly Layer[],
  /** Squares to keep free at the edge. The map grows for that. */
  near: number,
  grow: (by: Growth, drawing: Drawing, kind: DrawTool) => Promise<boolean>,
  /** Where all of it goes. What is on the others is left alone. */
  floor: number,
  /** Asks for the words that go at a spot. */
  write: (spot: Spot) => void,
) {
  const [kind, setKind] = useState(startsWith);
  const [stamp, setStamp] = useState<StampIcon | 'text'>('door');
  /** Nothing was done yet, so what the journal says still counts. A new floor gets its stairs late. */
  const untouched = useRef(true);
  const steps = useSteps(start, (drawing) => {
    untouched.current = false;
    return save(drawing, kind);
  });
  /** Words were asked for, and come from the journal once they are written. */
  const waiting = useRef(false);
  const stroke = useRef<Stroke | null>(null);
  /** The map is getting larger for what was drawn last. */
  const growing = useRef<{ by: Growth; next: Drawing } | null>(null);
  const { across, down } = steps.value;
  const grid = { across, down };

  const add = (before: Drawing, shape: Shape): Drawing => ({
    ...before,
    shapes: [...before.shapes, withFloor(shape, floor)],
  });
  const put = (before: Drawing, icon: StampIcon, spot: Spot) =>
    withStamp(before, withFloor(stampAt(icon, before, spot), floor));
  const rubTo = (now: Stroke, spot: Spot) => {
    const [right, below] = [spot.x - now.last.x, spot.y - now.last.y];
    const count = Math.max(1, Math.ceil(Math.hypot(right * across, below * down) / rubStep));
    for (let i = 1; i <= count; i++) {
      const at = { x: now.last.x + (right * i) / count, y: now.last.y + (below * i) / count };
      const rubbed = rubOut(onFloor(steps.now(), floor), at, now.among, now.wide);
      if (!rubbed) continue;
      // Rubbing out a line never takes the room under it along.
      now.among = [rubbed.layer];
      if (rubbed.layer !== 'lines') buzz('pick');
      steps.show(putFloor(steps.now(), floor, rubbed.drawing));
    }
  };
  const drawTo = (now: Stroke, spot: Spot) => {
    if (kind === 'stamps') {
      if (stamp !== 'text') steps.show(put(now.before, stamp, spot));
      return;
    }
    const points = lineTo(now.points, spot);
    if (points === now.points) return;
    now.points = points;
    steps.show(add(now.before, { kind: 'pen', points }));
  };

  const ask = (spot: Spot) => {
    waiting.current = true;
    const inside = (at: number) => Math.min(1, Math.max(0, at));
    void steps.settled().then(() => write(withFloor<Spot>({ x: inside(spot.x), y: inside(spot.y) }, floor)));
  };

  const tool: FingerTool = {
    grid,
    start: (spot, wide) => {
      if (growing.current) return;
      waiting.current = false;
      untouched.current = false;
      const now: Stroke = { before: steps.now(), points: [], last: spot, among, wide };
      stroke.current = now;
      if (kind === 'erase') rubTo(now, spot);
      else drawTo(now, spot);
    },
    move: (spot) => {
      const now = stroke.current;
      if (!now) return;
      if (kind === 'erase') rubTo(now, spot);
      else drawTo(now, spot);
      now.last = spot;
    },
    end: () => {
      const now = stroke.current;
      stroke.current = null;
      if (!now) return;
      if (kind === 'erase') return steps.commit();
      if (kind === 'stamps' && stamp === 'text') return ask(now.last);
      const touched = kind === 'stamps' ? [now.last.x, now.last.y] : now.points;
      /** What the line or stamp turns into, once there is room for it. */
      const finish = (before: Drawing, points: number[], last: Spot): Drawing | null => {
        if (kind === 'stamps') return stamp === 'text' ? null : put(before, stamp, last);
        const inside = points.map((value) => Math.min(1, Math.max(0, value)));
        const shape: Shape | null =
          kind === 'rooms' ? tidy(inside, onFloor(before, floor)) : { kind: 'pen', points: inside };
        return shape && add(before, shape);
      };
      const by = roomNeeded(touched, grid, near);
      const next = by
        ? finish(growDrawing(now.before, by), growPoints(now.points, grid, by), growSpot(now.last, grid, by))
        : finish(now.before, now.points, now.last);
      if (!next) return steps.drop();
      // The line falls into place, and that can be felt.
      if (kind !== 'pen') buzz('hold');
      if (!by) {
        steps.show(next);
        return steps.commit();
      }
      growing.current = { by, next };
      steps.queue(async () => {
        if (await grow(by, next, kind)) return;
        growing.current = null;
        steps.drop();
      });
    },
    cancel: () => {
      stroke.current = null;
      steps.drop();
    },
    middle:
      kind === 'rooms'
        ? {
            label: 'Put a room in the middle',
            act: (spot) => {
              const [x, y] = cellAt(grid, spot);
              const from: Cell = [Math.max(0, x - middleRoom), Math.max(0, y - middleRoom)];
              const to: Cell = [Math.min(across - 1, x + middleRoom), Math.min(down - 1, y + middleRoom)];
              steps.show(add(steps.now(), roomBetween(from, to)));
              steps.commit();
            },
          }
        : kind === 'stamps'
          ? {
              label: stamp === 'text' ? 'Write in the middle' : `Put it in the middle: ${stamps[stamp]}`,
              act: (spot) => {
                if (stamp === 'text') return ask(spot);
                steps.show(put(steps.now(), stamp, spot));
                steps.commit();
              },
            }
          : null,
  };
  const { value: drawing, undo, settled } = steps;
  const begin = (from: Drawing) => {
    untouched.current = true;
    steps.begin(from);
  };
  /** Changes all of it at once, as one step for Undo. */
  const change = (next: Drawing) => {
    steps.show(next);
    steps.commit();
  };
  /** The map has its new size. Without this the drawing would still have the old one. */
  const arrive = () => {
    const grown = growing.current;
    growing.current = null;
    if (grown) steps.arrive(grown.next, (old) => growDrawing(old, grown.by));
  };
  /** Words were written on another page, so the drawing in the journal is newer than the one here. */
  const refresh = (saved: Drawing) => {
    if (untouched.current) return steps.begin(saved);
    if (!waiting.current) return;
    waiting.current = false;
    steps.arrive(saved, (old) => old);
  };
  return { arrive, refresh, change, stamp, setStamp, tool, kind, setKind, drawing, begin, undo, settled };
}

export type FogTool = 'open' | 'covered';

/** Rubbing fog away with a finger, or putting it back. */
export function useFogTool(start: Fog, floor: number, save: (fog: Fog) => Promise<unknown>) {
  const [kind, setKind] = useState<FogTool>('open');
  const steps = useSteps(start, save);
  const last = useRef<Spot | null>(null);
  const rub = (at: Spot) => {
    const spot = withFloor(at, floor);
    steps.show(
      last.current ? rubAlong(steps.now(), last.current, spot, kind) : rubFog(steps.now(), spot, kind),
    );
    last.current = spot;
  };
  const tool: FingerTool = {
    start: rub,
    move: rub,
    end: () => {
      last.current = null;
      steps.commit();
    },
    cancel: () => {
      last.current = null;
      steps.drop();
    },
    middle: {
      label: kind === 'open' ? 'Rub away the middle' : 'Cover the middle',
      act: (spot) => {
        steps.show(rubFog(steps.now(), withFloor(spot, floor), kind));
        steps.commit();
      },
    },
  };
  const { value: fog, begin, undo, settled } = steps;
  return { tool, kind, setKind, fog, begin, undo, settled };
}
