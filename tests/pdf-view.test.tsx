import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions } from 'react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PdfView } from '@/components/guides/pdf-view';
import { pdfAddressOf } from '@/domain/journal/link-address';
import type { Link } from '@/domain/journal/link';
import { AppText } from '@/components/ui/app-text';

const mockAsked: unknown[][] = [];
/** Stands in for the Swift part. */
jest.mock('expo', () => {
  const { createElement, useImperativeHandle } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const actual = jest.requireActual('expo');
  const ask =
    (name: string) =>
    async (...given: unknown[]) =>
      void mockAsked.push([name, ...given]);
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'PdfPages' ? {} : actual.requireOptionalNativeModule(name),
    requireNativeView: (name: string) =>
      function Native({ ref, ...props }: { ref?: never }) {
        useImperativeHandle(ref, () => ({
          go: ask('go'),
          zoom: ask('zoom'),
          turn: ask('turn'),
          find: ask('find'),
          step: ask('step'),
        }));
        return createElement(View, { testID: name, ...props });
      },
  };
});
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('@/state/files/guide-files', () => ({ findPdf: async () => 'file:///guides/a.pdf' }));

const link = {
  id: 'one',
  url: pdfAddressOf('ab'.repeat(32)),
  place: { in: 'pdf', page: 3, of: 9, within: 0.5 },
} as Link;
const onPlace = jest.fn();
const open = async (width: number, height: number) => {
  jest.useFakeTimers();
  Dimensions.set({ window: { width, height, scale: 2, fontScale: 1 } });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width, height },
        insets: { top: 40, bottom: 20, left: 0, right: 0 },
      }}>
      <PdfView
        link={link}
        onPlace={onPlace}
        onOutside={jest.fn()}
        header={<AppText>Lantern manual</AppText>}
      />
    </SafeAreaProvider>,
  );
  await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
  const pages = screen.getByTestId('PdfPages');
  await act(async () => pages.props.onPlace({ nativeEvent: { page: 3, within: 0.5, of: 9 } }));
};
beforeEach(() => {
  mockAsked.length = 0;
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => jest.useRealTimers());

it('opens at the place, goes to a page, and finds a word', async () => {
  await open(390, 844);
  expect(screen.getByTestId('PdfPages').props).toMatchObject({ startPage: 3, startWithin: 0.5 });
  expect(onPlace).toHaveBeenLastCalledWith({ in: 'pdf', page: 3, of: 9, within: 0.5 });
  await fireEvent.press(screen.getByRole('button', { name: 'Larger' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Find a word' }));
  await fireEvent.changeText(screen.getByLabelText('Find a word'), 'lan');
  // The last letters of quick typing are only in the box when Search is tapped.
  await fireEvent(screen.getByLabelText('Find a word'), 'submitEditing', {
    nativeEvent: { text: 'lantern ' },
  });
  await act(async () => screen.getByTestId('PdfPages').props.onFind({ nativeEvent: { at: 2, of: 5 } }));
  expect(screen.getByText('2 of 5')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next one' }));
  expect(mockAsked).toEqual([
    ['zoom', true],
    ['find', 'lantern'],
    ['step', true],
  ]);
  // On a phone the controls never go.
  await act(async () => void (await jest.advanceTimersByTimeAsync(5000)));
  expect(screen.getByText('Lantern manual')).toBeTruthy();
});

it('leaves only the page on a large screen held upright, until a tap anywhere', async () => {
  await open(669, 951);
  expect(screen.getByText('Lantern manual')).toBeTruthy();
  await act(async () => void (await jest.advanceTimersByTimeAsync(3000)));
  expect(screen.queryByText('Lantern manual')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Larger' })).toBeNull();
  await act(async () => screen.getByTestId('PdfPages').props.onTouch());
  expect(screen.getByText('Lantern manual')).toBeTruthy();
  await act(async () => screen.getByTestId('PdfPages').props.onTouch());
  expect(screen.queryByText('Lantern manual')).toBeNull();
});
