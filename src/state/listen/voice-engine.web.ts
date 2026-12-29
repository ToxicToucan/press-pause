/** What the browser preview uses in place of voice-engine.ts. The bundler picks it because of `.web` in its name. */

import type { Line } from './voice-engine';

/** The browser preview has no downloaded voices. */
export const restVoice = () => Promise.resolve();
export const makeSound = async (
  _line: Line,
  _isWanted: () => boolean,
): Promise<{ wav: Uint8Array; seconds: number } | null> => null;
