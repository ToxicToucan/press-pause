/** Tells when the player puts the app away, so nothing goes on talking or listening. */

import { AppState } from 'react-native';

import { desktop } from '@/config/desktop';

/**
 * On a phone that is when another app comes to the front. On a PC a game may lie over the window and the voice
 * goes on, so only closing the window counts. Returns a way to stop.
 */
export function whenPutAway(run: () => void): () => void {
  if (desktop) return desktop.hear('put-away', run);
  const listener = AppState.addEventListener('change', (next) => {
    if (next === 'background') run();
  });
  return () => listener.remove();
}
