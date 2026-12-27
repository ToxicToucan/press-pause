import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { MakesRoom } from '@/components/feel';

// iOS ignores a style that drops a transform it has animated, so a dropped tab stayed in its old gap.
it('puts things back by moving them, and never by dropping the transform', async () => {
  const room = (isOn: boolean) => (
    <MakesRoom isOn={isOn} by={isOn ? { x: 0, y: -51 } : undefined}>
      <Text>Items</Text>
    </MakesRoom>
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
