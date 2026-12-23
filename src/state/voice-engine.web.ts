import type { Line } from './voice-engine';

/** The browser preview has no downloaded voices. */
export const canSpeak = false;
export const restVoice = () => Promise.resolve();
export const makeSound = async (
  _line: Line,
  _isWanted: () => boolean,
): Promise<{ wav: Uint8Array; seconds: number } | null> => null;
