/** What came up over a page goes when it is pulled down, and only then. */
import { act, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { usePullDown } from '@/components/touch/motion';

const moveTo = jest.fn();
const back = jest.fn();
const onGone = jest.fn();
const Sheet = () => <View testID="sheet" {...usePullDown(moveTo, back, onGone)} />;

/** A finger that goes from one place to the next, in steps of `ms`. */
async function drag(steps: [number, number][], ms: number): Promise<boolean> {
  const start = 1000;
  const at = (step: number) => {
    const [x, y] = steps[step];
    const [wasX, wasY] = steps[Math.max(0, step - 1)];
    const track = {
      touchActive: true,
      startPageX: steps[0][0],
      startPageY: steps[0][1],
      startTimeStamp: start,
      currentPageX: x,
      currentPageY: y,
      currentTimeStamp: start + step * ms,
      previousPageX: wasX,
      previousPageY: wasY,
      previousTimeStamp: start + (step - 1) * ms,
    };
    return {
      nativeEvent: { touches: [{}], changedTouches: [{}], pageX: x, pageY: y, timestamp: start + step * ms },
      touchHistory: {
        touchBank: [track],
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: start + step * ms,
      },
    };
  };
  const props = screen.getByTestId('sheet').props as Record<string, (event: unknown) => unknown>;
  props.onStartShouldSetResponderCapture(at(0));
  props.onMoveShouldSetResponderCapture(at(1));
  if (!props.onMoveShouldSetResponder(at(1))) return false;
  await act(async () => void props.onResponderGrant(at(1)));
  for (let step = 2; step < steps.length; step++) await act(async () => void props.onResponderMove(at(step)));
  await act(async () => void props.onResponderRelease(at(steps.length - 1)));
  return true;
}

beforeEach(() => jest.clearAllMocks());

it('goes when it is pulled far enough', async () => {
  await render(<Sheet />);
  expect(
    await drag(
      [
        [100, 100],
        [100, 120],
        [100, 160],
        [100, 200],
      ],
      200,
    ),
  ).toBe(true);
  expect(moveTo).toHaveBeenCalled();
  expect(onGone).toHaveBeenCalledTimes(1);
  expect(back).not.toHaveBeenCalled();
});

it('comes back after a short pull', async () => {
  await render(<Sheet />);
  await drag(
    [
      [100, 100],
      [100, 110],
      [100, 125],
    ],
    200,
  );
  expect(back).toHaveBeenCalledTimes(1);
  expect(onGone).not.toHaveBeenCalled();
});

it('leaves a swipe to the side or up alone', async () => {
  await render(<Sheet />);
  expect(
    await drag(
      [
        [100, 100],
        [140, 112],
      ],
      50,
    ),
  ).toBe(false);
  expect(
    await drag(
      [
        [100, 100],
        [100, 60],
      ],
      50,
    ),
  ).toBe(false);
});

it('takes a finger that starts between the buttons at once, and leaves a tap there alone', async () => {
  await render(<Sheet />);
  const props = screen.getByTestId('sheet').props as Record<string, (event: unknown) => unknown>;
  expect(props.onStartShouldSetResponder({ nativeEvent: { touches: [{}] } })).toBe(true);
  await drag(
    [
      [100, 100],
      [100, 109],
      [100, 109],
    ],
    50,
  );
  expect(onGone).not.toHaveBeenCalled();
});
