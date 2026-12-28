import type { GestureResponderEvent } from 'react-native';

import { ShelfTaps } from '@/components/shelf-taps';

const at = (x: number) => ({ x, y: 100 });
let isTouched = false;
const make = () => {
  const taps = new ShelfTaps(() => isTouched);
  const [open, turn] = [jest.fn(), jest.fn()];
  taps.serve(turn);
  return { taps, open, turn, tap: (id: string, x: number) => taps.tap(id, at(x), () => open(id)) };
};
beforeEach(() => {
  jest.useFakeTimers();
  isTouched = false;
});
afterEach(() => jest.useRealTimers());

it('opens with one tap and turns with two', () => {
  const { tap, open, turn } = make();
  expect(tap('a', 50)).toBe(true);
  jest.advanceTimersByTime(300);
  expect(open.mock.calls).toEqual([['a']]);
  tap('a', 50);
  jest.advanceTimersByTime(150);
  expect(tap('a', 55)).toBe(false);
  jest.advanceTimersByTime(2000);
  expect(turn.mock.calls).toEqual([['a']]);
  expect(open).toHaveBeenCalledTimes(1);
});

it('goes on turning the same one, also when another or nothing is under the finger by then', () => {
  const { taps, tap, open, turn } = make();
  const beside = (x: number) => {
    const event = { nativeEvent: { pageX: x, pageY: 100 } } as unknown as GestureResponderEvent;
    taps.touches.onTouchStart(event);
    taps.touches.onTouchEnd(event);
    jest.advanceTimersByTime(1);
  };
  beside(50);
  tap('a', 50);
  tap('a', 50);
  jest.advanceTimersByTime(300);
  tap('b', 50);
  jest.advanceTimersByTime(300);
  beside(52);
  // Too far away, and too late.
  beside(200);
  jest.advanceTimersByTime(600);
  beside(50);
  expect(turn.mock.calls).toEqual([['a'], ['a'], ['a']]);
  expect(open).not.toHaveBeenCalled();
  tap('b', 50);
  jest.advanceTimersByTime(300);
  expect(open.mock.calls).toEqual([['b']]);
});

it('waits for a finger that is down, and does nothing when that one scrolls or holds', () => {
  const { tap, open, turn } = make();
  tap('a', 50);
  isTouched = true;
  jest.advanceTimersByTime(300);
  expect(open).not.toHaveBeenCalled();
  isTouched = false;
  tap('a', 50);
  expect(turn).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1000);
  tap('a', 50);
  isTouched = true;
  jest.advanceTimersByTime(300);
  isTouched = false;
  jest.advanceTimersByTime(300);
  expect(open).not.toHaveBeenCalled();
});

it('says when a tap turned out to be neither one nor two', () => {
  const { taps, open } = make();
  const onStay = jest.fn();
  taps.tap('a', at(50), open, onStay);
  isTouched = true;
  jest.advanceTimersByTime(260);
  isTouched = false;
  jest.advanceTimersByTime(60);
  expect(onStay).toHaveBeenCalledTimes(1);
  taps.tap('a', at(50), open, onStay);
  taps.tap('a', at(50), open, onStay);
  expect(onStay).toHaveBeenCalledTimes(2);
  expect(open).not.toHaveBeenCalled();
});

it('opens the second one when two are tapped quickly', () => {
  const { tap, open, turn } = make();
  tap('a', 50);
  tap('b', 200);
  jest.advanceTimersByTime(300);
  expect(open.mock.calls).toEqual([['b']]);
  expect(turn).not.toHaveBeenCalled();
});
