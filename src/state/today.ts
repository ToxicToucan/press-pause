/** What day it is, for words such as "Today". It changes at midnight and when the app comes back the next day. */

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { today } from '@/domain/basics/dates';
import { Listeners } from '@/domain/basics/listeners';

let now = new Date();
const listeners = new Listeners();

/** The same answer for the whole day, so nothing is drawn again before it is over. */
function read(): Date {
  const next = new Date();
  if (today(next) !== today(now)) now = next;
  return now;
}

/** A little after midnight, because a clock can be a moment early. */
const toMidnight = () => {
  const at = new Date();
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, 0, 0, 1).getTime() - at.getTime();
};

/** One clock for everything that asks. It stops when nothing on the screen does. */
let stop: (() => void) | null = null;
let count = 0;

function start(): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const look = () => {
    clearTimeout(timer);
    timer = setTimeout(look, toMidnight());
    listeners.tell();
  };
  timer = setTimeout(look, toMidnight());
  // The clock stands still while the app is away.
  const back = AppState.addEventListener('change', (state) => state === 'active' && look());
  return () => {
    clearTimeout(timer);
    back.remove();
  };
}

function follow(tell: () => void): () => void {
  const leave = listeners.add(tell);
  if (count++ === 0) stop = start();
  return () => {
    leave();
    if (--count === 0) stop?.();
  };
}

/**
 * Today, for `describeDay` and its like. Ask for it in the component that shows the words. Without it the
 * React Compiler keeps them, and yesterday evening is still "Today" in the morning.
 */
export const useToday = (): Date => useSyncExternalStore(follow, read);
