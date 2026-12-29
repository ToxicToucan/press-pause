/** Knows where a page is scrolled while it scrolls by itself, because iOS says so only later. */

import { useState } from 'react';
import type { NativeScrollEvent } from 'react-native';

/** Reports of the last step still come in this long after it. */
const lateMs = 120;

/**
 * Where a list is that is moved along by itself while something is held. iOS says where it is a moment
 * late, so a next step from there would lose part of the one before, and the list would stutter. The
 * steps are added up here instead, and stop at both ends, or turning back would first have to make up
 * for what went too far.
 */
export class SteadyScroll {
  current = 0;
  private end = Infinity;
  private moved = 0;
  private late: ReturnType<typeof setTimeout> | undefined;
  constructor(private readonly axis: 'x' | 'y') {}

  /** For `onScroll`. */
  seen({ contentOffset, contentSize, layoutMeasurement }: Partial<NativeScrollEvent>) {
    const at = contentOffset?.[this.axis] ?? 0;
    const side = this.axis === 'x' ? 'width' : 'height';
    if (contentSize && layoutMeasurement) this.end = Math.max(0, contentSize[side] - layoutMeasurement[side]);
    clearTimeout(this.late);
    if (Date.now() - this.moved > lateMs) this.current = at;
    else this.late = setTimeout(() => (this.current = at), lateMs);
  }
  /** Where it has to go. */
  by(distance: number): number {
    clearTimeout(this.late);
    this.moved = Date.now();
    this.current = Math.max(0, Math.min(this.end, this.current + distance));
    return this.current;
  }
  /** Another list is in its place. */
  restart() {
    clearTimeout(this.late);
    this.current = 0;
    this.moved = 0;
    this.end = Infinity;
  }
}

export const useSteadyScroll = (axis: 'x' | 'y') => useState(() => new SteadyScroll(axis))[0];
