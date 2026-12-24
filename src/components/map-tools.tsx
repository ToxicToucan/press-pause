import { useRef, useState } from 'react';

import {
  cellAt,
  isDrawn,
  layerOf,
  lineTo,
  roomBetween,
  shapeAt,
  walkTo,
  type Cell,
  type Drawing,
  type DrawTool,
  type Layer,
  type Shape,
} from '@/domain/drawing';
import { rubAlong, rubFog, type Fog } from '@/domain/fog';
import type { Spot } from '@/domain/map';
import { buzz } from '@/state/feel';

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
    /** What the finger did since it came down doesn't count. */
    drop: () => show(saved.current),
    undo:
      back.length > 0
        ? () => {
            const before = back[back.length - 1];
            setBack(back.slice(0, -1));
            show(before);
            keep(before);
          }
        : null,
    /** Everything is in the journal. */
    settled: () => saving.current,
  };
}

const isSame = (a: Shape, b: Shape) =>
  a.kind === 'pen' && b.kind === 'pen' ? a.points === b.points : JSON.stringify(a) === JSON.stringify(b);

/** The room that VoiceOver puts in the middle, in squares to each side. */
const middleRoom = 2;

/** `start` is what is on the map when the page opens. `begin` starts over from what is there later. */
export function useDrawTool(start: Drawing, save: (drawing: Drawing) => Promise<unknown>) {
  const [kind, setKind] = useState<DrawTool>('pen');
  const steps = useSteps(start, save);
  const stroke = useRef<{ from: Cell; before: Drawing; shape: Shape | null; layer?: Layer } | null>(null);
  const { across, down } = steps.value;
  const grid = { across, down };

  const add = (before: Drawing, shape: Shape): Drawing =>
    isDrawn(shape) ? { ...before, shapes: [...before.shapes, shape] } : before;
  const rubOut = (spot: Spot) => {
    const found = shapeAt(steps.now(), spot, stroke.current?.layer);
    if (!found || !stroke.current) return;
    // Rubbing out a line never takes the room under it along.
    stroke.current.layer = layerOf(found);
    buzz('pick');
    const { shapes, ...rest } = steps.now();
    steps.show({ ...rest, shapes: shapes.filter((shape) => shape !== found) });
  };

  const tool: FingerTool = {
    grid,
    start: (spot) => {
      const from = cellAt(grid, spot);
      const before = steps.now();
      const shape: Shape | null =
        kind === 'pen'
          ? { kind, points: lineTo([], spot) }
          : kind === 'room'
            ? roomBetween(from, from)
            : kind === 'path'
              ? { kind, cells: [from] }
              : null;
      stroke.current = { from, before, shape };
      if (kind === 'erase') rubOut(spot);
      else if (shape) steps.show(add(before, shape));
    },
    move: (spot) => {
      const now = stroke.current;
      if (!now) return;
      const old = now.shape;
      if (!old) return rubOut(spot);
      const next: Shape =
        old.kind === 'pen'
          ? { ...old, points: lineTo(old.points, spot) }
          : old.kind === 'room'
            ? roomBetween(now.from, cellAt(grid, spot))
            : { ...old, cells: walkTo(old.cells, grid, spot) };
      if (isSame(old, next)) return;
      // Each square it snaps to can be felt.
      if (next.kind !== 'pen') buzz('pick');
      now.shape = next;
      steps.show(add(now.before, next));
    },
    end: () => {
      stroke.current = null;
      steps.commit();
    },
    cancel: () => {
      stroke.current = null;
      steps.drop();
    },
    middle:
      kind === 'room'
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
        : null,
  };
  const { value: drawing, begin, undo, settled } = steps;
  return { tool, kind, setKind, drawing, begin, undo, settled };
}

export type FogTool = 'open' | 'covered';

export function useFogTool(start: Fog, save: (fog: Fog) => Promise<unknown>) {
  const [kind, setKind] = useState<FogTool>('open');
  const steps = useSteps(start, save);
  const last = useRef<Spot | null>(null);
  const rub = (spot: Spot) => {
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
        steps.show(rubFog(steps.now(), spot, kind));
        steps.commit();
      },
    },
  };
  const { value: fog, begin, undo, settled } = steps;
  return { tool, kind, setKind, fog, begin, undo, settled };
}
