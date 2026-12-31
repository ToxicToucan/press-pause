/** Undo and Redo on Home, and rows that slide under a finger. */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { Steps } from '@/components/library/home-history';
import { SwipeRow } from '@/components/touch/swipe-row';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

/** A list that games are put on, with each change offered to be taken back. */
const make = () => {
  const steps = new Steps();
  const said: string[] = [];
  const visits: string[] = [];
  let list: string[] = [];
  steps.setOffer((message) => void said.push(message));
  steps.setPlace({ where: 'all', visit: (where) => void visits.push(where) });
  const add = (name: string) => {
    list = [...list, name];
    steps.offer(
      `Added ${name}`,
      async () => {
        list = list.filter((one) => one !== name);
      },
      { again: () => add(name) },
    );
  };
  return { steps, said, visits, add, list: () => list };
};

it('goes back through several steps and on again, and forgets what comes after once something new is done', async () => {
  const { steps, said, add, list } = make();
  add('a');
  add('b');
  expect(steps.get()).toEqual({ undo: 'Added b', redo: null });
  await steps.back();
  await steps.back();
  expect(list()).toEqual([]);
  expect(said.at(-1)).toBe('Undid: Added a');
  expect(steps.get()).toEqual({ undo: null, redo: 'Added a' });
  await steps.forward();
  expect(list()).toEqual(['a']);
  // The one after it can still be done again.
  expect(steps.get()).toEqual({ undo: 'Added a', redo: 'Added b' });
  jest.advanceTimersByTime(2000);
  add('c');
  expect(steps.get()).toEqual({ undo: 'Added c', redo: null });
});

it('opens the bookcase where it happened, and keeps a step that could not be taken back', async () => {
  const { steps, said, visits, add } = make();
  add('a');
  steps.setPlace({ where: 'favorites', visit: (where) => void visits.push(where) });
  await steps.back();
  expect(visits).toEqual(['all']);
  steps.offer('Broke', async () => {
    throw new Error('No');
  });
  await steps.back();
  expect(said.at(-1)).toBe("That didn't work");
  expect(steps.get().undo).toBe('Broke');
});

it('forgets its steps when the journal was changed from elsewhere, and not by its own', () => {
  const { steps, add } = make();
  steps.saw('one');
  add('a');
  steps.saw('two');
  jest.advanceTimersByTime(3000);
  expect(steps.get().undo).toBe('Added a');
  steps.saw('three');
  jest.advanceTimersByTime(3000);
  expect(steps.get()).toEqual({ undo: null, redo: null });
});

it('ticks a row that is swiped to the right, and shows its buttons to the left', async () => {
  const [onDo, onDelete] = [jest.fn(), jest.fn()];
  const app = await render(
    <SwipeRow right={{ label: 'Finish', onDo }} left={[{ label: 'Delete', onPress: onDelete, isBad: true }]}>
      <View testID="row" />
    </SwipeRow>,
  );
  const row = app.root!;
  const layout = { width: 300, height: 50, x: 0, y: 0 };
  await act(async () =>
    (row.props as { onLayout: (event: unknown) => void }).onLayout({ nativeEvent: { layout } }),
  );
  let time = 1;
  const swipe = async (from: number, to: number) => {
    const start = (time += 1000);
    const at = (x: number, was: number) => {
      time += 30;
      const track = {
        touchActive: true,
        startPageX: from,
        startPageY: 10,
        startTimeStamp: start,
        currentPageX: x,
        currentPageY: 10,
        currentTimeStamp: time,
        previousPageX: was,
        previousPageY: 10,
        previousTimeStamp: time - 30,
      };
      return {
        nativeEvent: { touches: [{}], changedTouches: [{}], pageX: x, pageY: 10, timestamp: time },
        touchHistory: {
          touchBank: [track],
          numberActiveTouches: 1,
          indexOfSingleActiveTouch: 0,
          mostRecentTimeStamp: time,
        },
      };
    };
    const props = row.props as Record<string, (event: unknown) => unknown>;
    props.onStartShouldSetResponderCapture(at(from, from));
    const step = Math.sign(to - from) * 20;
    const takes = props.onMoveShouldSetResponderCapture(at(from + step, from));
    if (!takes) return false;
    await act(async () => void props.onResponderGrant(at(from + step, from)));
    await act(async () => void props.onResponderMove(at(to, from + step)));
    await act(async () => void props.onResponderRelease(at(to, to)));
    await act(async () => void (await jest.advanceTimersByTimeAsync(400)));
    return true;
  };
  // From the edge of the screen a swipe goes back a page.
  expect(await swipe(10, 160)).toBe(false);
  expect(await swipe(100, 250)).toBe(true);
  expect(onDo).toHaveBeenCalledTimes(1);
  expect(await swipe(250, 100)).toBe(true);
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(onDo).toHaveBeenCalledTimes(1);
});
