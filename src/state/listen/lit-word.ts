/** Which word is being said right now, for the one line on the screen that lights it up. */

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { Listeners } from '@/domain/basics/listeners';

/** Often enough that the light is never seen to be late. */
const lookEvery = 50;

/** Asks the voice. The narrator hands this over when it starts to talk. */
let look: () => number | null = () => null;
let lit: number | null = null;
const listeners = new Listeners();
let watching = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function update() {
  const word = look();
  if (word === lit) return;
  lit = word;
  listeners.tell();
}

/** From now on this says which word it is, as its number in the line. */
export function lightWith(next: () => number | null): void {
  look = next;
  update();
}

/** Only looks while a line is on the screen, and nobody sees it while the app is away. */
function watch(listener: () => void) {
  const stop = listeners.add(listener);
  update();
  if (++watching === 1)
    timer = setInterval(() => AppState.currentState !== 'background' && update(), lookEvery);
  return () => {
    stop();
    if (--watching === 0) clearInterval(timer);
  };
}

/** For a page where nothing is read right now, so nobody looks for nothing. */
const rest = () => () => undefined;

/** The number of the word that is being said. Null when the voice doesn't tell, and then the line is enough. */
export const useLitWord = (isOn = true) =>
  useSyncExternalStore(isOn ? watch : rest, () => (isOn ? lit : null));
