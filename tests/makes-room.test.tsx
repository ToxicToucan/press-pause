import { act, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet, Text } from 'react-native';

import { SlideAside } from '@/components/touch/motion';

// iOS ignores a style that drops a transform it has animated, so a dropped tab stayed in its old gap.
it('puts things back by moving them, and never by dropping the transform', async () => {
  const room = (isOn: boolean) => (
    <SlideAside isOn={isOn} by={isOn ? { x: 0, y: -51 } : undefined}>
      <Text>Items</Text>
    </SlideAside>
  );
  const place = () => StyleSheet.flatten(screen.root?.props.style).transform;
  await render(room(false));
  const still = [{ translateX: 0 }, { translateY: 0 }];
  expect(place()).toEqual(still);
  await screen.rerender(room(true));
  expect(place()).toHaveLength(2);
  await screen.rerender(room(false));
  expect(place()).toEqual(still);
});

// It once had a value of its own while it was held, and iOS kept the last one: a dropped tab lay under its neighbor.
it('moves the held one with the finger, and puts it back the same way', async () => {
  const finger = new Animated.ValueXY({ x: 0, y: 12 });
  const listeners = jest.spyOn(finger, 'removeListener');
  const room = (isHeld: boolean) => (
    <SlideAside isOn={isHeld} follows={isHeld ? finger : undefined}>
      <Text>Mysteries</Text>
    </SlideAside>
  );
  const place = () => StyleSheet.flatten(screen.root?.props.style).transform;
  await render(room(false));
  await screen.rerender(room(true));
  await screen.rerender(room(true));
  expect(place()).toEqual([{ translateX: 0 }, { translateY: 12 }]);
  await act(() => finger.setValue({ x: 3, y: 65 }));
  await screen.rerender(room(true));
  expect(place()).toEqual([{ translateX: 3 }, { translateY: 65 }]);
  // The finger's own value stays where it was let go, and that must not matter.
  await screen.rerender(room(false));
  await screen.rerender(room(false));
  expect(place()).toEqual([{ translateX: 0 }, { translateY: 0 }]);
  expect(listeners).toHaveBeenCalled();
});
