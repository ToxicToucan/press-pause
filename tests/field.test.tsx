import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Keyboard } from 'react-native';

import { Field } from '@/components/field';

jest.mock('@/state/dictation', () => ({ canDictate: true, dictate: jest.fn() }));
jest.mock('@/components/use-dictation', () => ({
  useDictation: () => ({ state: 'off', problem: null, toggle: () => {}, onTyped: () => {}, onCursor: () => {} }),
}));

function Typed({ start = '', lines, fills }: { start?: string; lines?: number; fills?: boolean }) {
  const [value, setValue] = useState(start);
  return <Field label="Note" value={value} onChangeText={setValue} lines={lines} fills={fills} />;
}

const checkmark = () => screen.queryByRole('button', { name: 'Close the keyboard' });

it.each([
  ['a page', { lines: 6 }],
  ['a page that fills its window', { lines: 3, fills: true }],
  ['a few lines', { lines: 2 }],
])('has a checkmark while typing in %s, which keeps the words', async (_name, props) => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
  await render(<Typed {...props} />);
  const box = () => screen.getByLabelText('Note');
  expect(checkmark()).toBeNull();
  await fireEvent(box(), 'focus');
  await fireEvent.changeText(box(), 'The gate opens at dusk');
  // The microphone stays on the left.
  expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
    'Talk instead of typing: Note',
    'Close the keyboard',
  ]);
  await fireEvent.press(checkmark()!);
  expect(dismiss).toHaveBeenCalledTimes(1);
  await fireEvent(box(), 'blur');
  expect(checkmark()).toBeNull();
  expect(box().props.value).toBe('The gate opens at dusk');
  dismiss.mockRestore();
});

it('leaves one line to the Done key', async () => {
  await render(<Typed />);
  await fireEvent(screen.getByLabelText('Note'), 'focus');
  expect(checkmark()).toBeNull();
  expect(screen.getByLabelText('Note').props.returnKeyType).toBe('done');
});
