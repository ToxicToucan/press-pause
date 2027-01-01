import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Animated, Keyboard, type EmitterSubscription } from 'react-native';

import { Field } from '@/components/writing/field';

jest.mock('@/state/dictation', () => ({ canDictate: true, dictate: jest.fn() }));
jest.mock('@/components/writing/use-dictation', () => ({
  useDictation: () => ({
    state: 'off',
    problem: null,
    toggle: () => {},
    onTyped: () => {},
    onCursor: () => {},
  }),
}));

function Typed({ start = '', lines }: { start?: string; lines?: number }) {
  const [value, setValue] = useState(start);
  return <Field label="Note" value={value} onChangeText={setValue} lines={lines} />;
}

const arrow = () => screen.queryByRole('button', { name: 'Close the keyboard' });

it.each([
  ['two lines', { lines: 2 }],
  ['a few lines', { lines: 4 }],
])('has an arrow for the keys while typing in %s, which keeps the words', async (_name, props) => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
  await render(<Typed {...props} />);
  const box = () => screen.getByLabelText('Note');
  expect(arrow()).toBeNull();
  await fireEvent(box(), 'focus');
  await fireEvent.changeText(box(), 'The gate opens at dusk');
  // The microphone stays on the left.
  expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
    'Talk instead of typing: Note',
    'Close the keyboard',
  ]);
  await fireEvent.press(arrow()!);
  expect(dismiss).toHaveBeenCalledTimes(1);
  await fireEvent(box(), 'blur');
  expect(arrow()).toBeNull();
  expect(box().props.value).toBe('The gate opens at dusk');
  dismiss.mockRestore();
});

it('leaves one line to the Done key', async () => {
  await render(<Typed />);
  await fireEvent(screen.getByLabelText('Note'), 'focus');
  expect(arrow()).toBeNull();
  expect(screen.getByLabelText('Note').props.returnKeyType).toBe('done');
});

it('keeps an X in a box that narrows down a list, and has none in a box to write in', async () => {
  await render(
    <>
      <Field label="Find in Places" finds value="mill" onChangeText={() => {}} />
      <Field label="Name" value="Mill" onChangeText={() => {}} />
    </>,
  );
  expect(screen.getByLabelText('Find in Places').props.clearButtonMode).toBe('always');
  expect(screen.getByLabelText('Name').props.clearButtonMode).toBeUndefined();
});

it('brings the arrow up only once the keyboard is there', async () => {
  jest.useFakeTimers();
  let arrived = () => {};
  const listen = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, tell) => {
    if (name === 'keyboardDidShow') arrived = tell as unknown as () => void;
    return { remove: () => {} } as EmitterSubscription;
  });
  const slide = jest.spyOn(Animated, 'timing');
  await render(<Typed lines={2} />);
  await fireEvent(screen.getByLabelText('Note'), 'focus');
  await act(() => jest.advanceTimersByTime(300));
  // The page still changes size, and the arrow would be carried along.
  expect(slide).not.toHaveBeenCalled();
  await act(() => arrived());
  await act(() => jest.advanceTimersByTime(200));
  expect(slide).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(100));
  expect(slide).toHaveBeenCalledTimes(1);
  slide.mockRestore();
  listen.mockRestore();
  jest.useRealTimers();
});
