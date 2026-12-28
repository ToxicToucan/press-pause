import { useEffect, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';

type Point = { x: number; y: number };

/** A second tap comes within this time, or it was one tap. */
export const oneTapMs = 240;
/** After a turn, a next tap within this time turns it again. */
const moreMs = 520;
/** While a finger is down it isn't known yet whether that is a second tap. */
const stillDownMs = 40;
/** A timer that is later than this says that the phone was busy. */
const lateMs = 30;
/** Taps this close to each other are on the same thing. */
export const sameSpot = 44;

/**
 * One tap on a box brings up its back, two turn it on its shelf. With the first one it already leaves
 * its place and begins to turn, so nothing seems to wait. A box that has turned may stand somewhere else,
 * so more taps on that spot go on turning it, whatever is under them by then.
 */
export class ShelfTaps {
  private pending: { id: string; at: Point; timer: ReturnType<typeof setTimeout>; onStay: () => void } | null = null;
  private turning: { id: string; at: Point; time: number } | null = null;

  private count = 0;
  private down: { at: Point; count: number } | null = null;
  private turn: (id: string) => void = () => undefined;

  /** `isTouched` says whether a finger is on a game. */
  constructor(private readonly isTouched: () => boolean) {}

  private isNear = (one: { at: Point } | null, at: Point) =>
    one !== null && Math.hypot(at.x - one.at.x, at.y - one.at.y) < sameSpot;

  serve(turn: (id: string) => void) {
    this.turn = turn;
  }
  private goesOn = (at: Point) => this.isNear(this.turning, at) && Date.now() - this.turning!.time < moreMs;
  private turnAgain({ id, at }: { id: string; at: Point }) {
    this.stop();
    this.turning = { id, at, time: Date.now() };
    this.turn(id);
  }

  /**
   * False when this was a second tap, or a later one. After true comes `open`, or `onStay` when it turned
   * out to be something else.
   */
  tap(id: string, at: Point, open: () => void, onStay: () => void = () => undefined): boolean {
    this.count += 1;
    const again = this.goesOn(at) ? this.turning : this.isNear(this.pending, at) ? this.pending : null;
    if (again) {
      this.turnAgain(again);
      return false;
    }
    this.stop();
    const wait = (ms: number, hasWaited: boolean) => {
      const start = Date.now();
      const timer = setTimeout(() => {
        // The phone was busy, so a second tap may not have been told yet.
        if (Date.now() - start > ms + lateMs) return wait(lateMs, hasWaited);
        if (this.isTouched()) return wait(stillDownMs, true);
        this.pending = null;
        // That finger didn't tap. It held something, or began to scroll.
        if (hasWaited) onStay();
        else open();
      }, ms);
      this.pending = { id, at, timer, onStay };
    };
    wait(oneTapMs, false);
    return true;
  }
  /** For the shelf around the boxes. A box that got narrow may leave nothing under the finger. */
  readonly touches = {
    onTouchStart: ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
      this.down = { at: { x: pageX, y: pageY }, count: this.count };
    },
    onTouchEnd: ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
      const { down } = this;
      const { turning } = this;
      if (!down || !turning || !this.goesOn(down.at) || Math.hypot(pageX - down.at.x, pageY - down.at.y) > 10) return;
      // A game that was tapped has said so by then.
      setTimeout(() => {
        if (this.count === down.count && this.turning === turning) this.turnAgain(turning);
      }, 0);
    },
  };
  stop = () => {
    const { pending } = this;
    clearTimeout(pending?.timer);
    this.pending = null;
    this.turning = null;
    pending?.onStay();
  };
}

export function useShelfTaps(isTouched: () => boolean, turn: (id: string) => void) {
  const [taps] = useState(() => new ShelfTaps(isTouched));
  useEffect(() => taps.serve(turn));
  useEffect(() => taps.stop, [taps]);
  return taps;
}
