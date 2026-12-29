/** Keeps what is drawn, with Undo and Redo, and saves it each time the pen lifts. */

import { useRef, useState } from 'react';

import type { Sketch } from '@/domain/sketch/sketch';

/** How many steps Undo goes back. */
const mostSteps = 100;

/**
 * `save` gets the drawing as it is after each step. While one is being saved, only the last of what came
 * since waits, so a fast pen never makes a queue.
 */
export function useSketch(start: Sketch, save: (sketch: Sketch) => Promise<unknown>) {
  const [sketch, setSketch] = useState(start);
  const [steps, setSteps] = useState<{ back: Sketch[]; ahead: Sketch[] }>({ back: [], ahead: [] });
  const [problem, setProblem] = useState<unknown>(null);
  /** The pen is faster than the screen, so what it changes is kept here too. */
  const now = useRef(start);
  const settled = useRef(start);
  const waiting = useRef<Sketch | null>(null);
  const saving = useRef<Promise<void> | null>(null);

  const saveAll = async () => {
    for (let next = waiting.current; next; next = waiting.current) {
      waiting.current = null;
      try {
        await save(next);
        setProblem(null);
      } catch (error) {
        setProblem(error);
        // Nothing newer came, so it is tried again with the next step or when the page closes.
        waiting.current ??= next;
        break;
      }
    }
    saving.current = null;
  };
  const keep = (next: Sketch) => {
    waiting.current = next;
    saving.current ??= saveAll();
  };
  const show = (next: Sketch) => {
    now.current = next;
    setSketch(next);
  };
  const go = (to: Sketch) => {
    settled.current = to;
    show(to);
    keep(to);
  };
  const commit = () => {
    const [before, next] = [settled.current, now.current];
    if (before === next) return;
    settled.current = next;
    setSteps(({ back }) => ({ back: [...back, before].slice(-mostSteps), ahead: [] }));
    keep(next);
  };

  return {
    sketch,
    problem,
    now: () => now.current,
    show,
    /** The pen lifted. */
    commit,
    /** What the pen did since it came down doesn't count. */
    drop: () => show(settled.current),
    change: (next: Sketch) => {
      show(next);
      commit();
    },
    undo:
      steps.back.length > 0
        ? () => {
            setSteps({ back: steps.back.slice(0, -1), ahead: [settled.current, ...steps.ahead] });
            go(steps.back.at(-1)!);
          }
        : null,
    redo:
      steps.ahead.length > 0
        ? () => {
            setSteps({ back: [...steps.back, settled.current], ahead: steps.ahead.slice(1) });
            go(steps.ahead[0]);
          }
        : null,
    /** Whether everything is in the journal. What failed before is tried once more. */
    settled: async () => {
      if (!saving.current && waiting.current) saving.current = saveAll();
      await saving.current;
      return waiting.current === null;
    },
  };
}
