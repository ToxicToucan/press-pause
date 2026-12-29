/** Undo and Redo on the board, while the app is open. */

import { useSyncExternalStore } from 'react';

/** One change, and how to go back and forth over it. */
type Step = { undo: () => Promise<unknown>; redo: () => Promise<unknown> };

type History = { done: Step[]; undone: Step[] };

const none: History = { done: [], undone: [] };
const most = 50;

/** Kept while the app is open, so a string made on its own page can be undone on the board. */
const histories = new Map<string, History>();
const listeners = new Set<() => void>();
/** One at a time, so quick taps can't run in the wrong order. */
let queue: Promise<unknown> = Promise.resolve();

const of = (gameId: string) => histories.get(gameId) ?? none;

function set(gameId: string, history: History) {
  histories.set(gameId, history);
  listeners.forEach((listener) => listener());
}

/** Call it after a change to a game's board or connections. The answer takes back just that one. */
export function recordStep(gameId: string, step: Step): () => Promise<unknown> {
  set(gameId, { done: [...of(gameId).done, step].slice(-most), undone: [] });
  return async () => {
    const { done, undone } = of(gameId);
    if (!done.includes(step)) return;
    await step.undo();
    set(gameId, { done: done.filter((other) => other !== step), undone });
  };
}

/** One step back or forward. Steps wait for each other, or two quick taps would undo the same one. */
function go(gameId: string, way: 'undo' | 'redo'): Promise<void> {
  const next = queue.then(async () => {
    const { done, undone } = of(gameId);
    const step = way === 'undo' ? done.at(-1) : undone.at(-1);
    if (!step) return;
    await step[way]();
    set(
      gameId,
      way === 'undo'
        ? { done: done.slice(0, -1), undone: [...undone, step] }
        : { done: [...done, step], undone: undone.slice(0, -1) },
    );
  });
  queue = next.catch(() => undefined);
  return next;
}

/** For the buttons Undo and Redo. */
export function useBoardHistory(gameId: string) {
  const { done, undone } = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => of(gameId),
  );
  return {
    canUndo: done.length > 0,
    canRedo: undone.length > 0,
    undo: () => go(gameId, 'undo'),
    redo: () => go(gameId, 'redo'),
  };
}
