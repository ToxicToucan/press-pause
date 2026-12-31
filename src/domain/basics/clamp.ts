/** Keeps a number inside its limits. */

/**
 * Keeps a value between two others: `clamp(12, 0, 10)` is 10.
 * The line 'worklet' lets animations use it too, which run beside the rest of the app.
 */
export function clamp(value: number, least: number, most: number): number {
  'worklet';
  return Math.min(most, Math.max(least, value));
}
