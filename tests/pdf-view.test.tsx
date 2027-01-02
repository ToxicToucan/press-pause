import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions } from 'react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PdfView } from '@/components/guides/pdf-view';
import { pdfAddressOf } from '@/domain/journal/link-address';
import { pageOf } from '@/domain/files/pdf-columns';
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
          show: ask('show'),
          under: async () => ({ page: 3, x: 0.1, y: 0.5, w: 0.4, h: 0.2 }),
        }));
        return createElement(View, { testID: name, ...props });
      },
  };
});
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('@/state/files/pdf-words', () => ({
  canReadPdfs: true,
  openWords: () => ({
    page: async (number: number) => mockPages(number),
    part: async () => ({ data: 'cGljdHVyZQ==', width: 400, height: 200 }),
    close: () => undefined,
  }),
}));
const mockReader = { playFrom: jest.fn(), listen: jest.fn(), stop: jest.fn(), isOn: false, index: 0 };
const mockHeard: { id: string; text: string }[][] = [];
jest.mock('@/components/listen/read-aloud', () => ({
  ...jest.requireActual('@/components/listen/read-aloud'),
  useReadAloud: (lines: { id: string; text: string }[]) => {
    mockHeard.push(lines);
    return { ...mockReader };
  },
  SmallControls: () => null,
  ReadingTrouble: () => null,
}));
jest.mock('@/state/files/guide-files', () => ({ findPdf: async () => 'file:///guides/a.pdf' }));

/** Two columns on page 3, and one sentence on each page after it. */
function mockPages(number: number) {
  const row = (text: string, x: number, y: number) =>
    text.split(' ').map((word, at) => ({ text: word, x: x + at * 40, y, w: 36, h: 10 }));
  if (number !== 3) return pageOf(600, 800, [row(`Page ${number} says this.`, 50, 100)]);
  const words = ['one two three four five', 'six seven eight nine ten', 'and then it ends here.'];
  return pageOf(600, 800, [
    ...words.map((text, at) => row(text, 50, 100 + at * 14)),
    ...words.map((text, at) => row(text.toUpperCase(), 330, 100 + at * 14)),
  ]);
}

const link = {
  id: 'one',
  url: pdfAddressOf('ab'.repeat(32)),
  place: { in: 'pdf', page: 3, of: 9, within: 0.5 },
} as Link;
const onPlace = jest.fn();
const onNote = jest.fn();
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
        onNote={onNote}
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

const pages = () => screen.getByTestId('PdfPages').props;
const touch = (page: number, x: number, y: number) =>
  act(async () => pages().onTouch({ nativeEvent: { page, x: x / 600, y: y / 800 } }));
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

it('makes a note of a sentence and a part of the page', async () => {
  await open(390, 844);
  await press('Make a note of something here');
  await touch(3, 300, 700);
  expect(screen.getByText('No words there. Draw a box around it instead.')).toBeTruthy();
  await touch(3, 60, 104);
  expect(pages().lights).toHaveLength(3);
  // A second tap takes it off.
  await touch(3, 60, 104);
  expect(pages().lights).toEqual([]);
  await touch(3, 60, 104);
  await press('Draw a box');
  const sheet = screen.getByLabelText('Draw a box here');
  const at = (locationX: number, locationY: number) => ({ nativeEvent: { locationX, locationY } });
  await fireEvent(sheet, 'responderGrant', at(10, 10));
  await fireEvent(sheet, 'responderMove', at(100, 90));
  await fireEvent(sheet, 'responderRelease', at(100, 90));
  await press('Make a note of 2');
  expect(onNote).toHaveBeenCalledWith({
    page: 3,
    of: 9,
    within: expect.closeTo(0.075, 3),
    text: 'one two three four five six seven eight nine ten and then it ends here.',
    photos: [{ data: 'cGljdHVyZQ==', width: 400, height: 200 }],
  });
  expect(screen.queryByText('Draw a box')).toBeNull();
});

it('reads from the page in view, after the columns have an order', async () => {
  await open(390, 844);
  await press('Listen from this page');
  expect(pages().lights).toHaveLength(2);
  await touch(3, 340, 104);
  await touch(3, 60, 104);
  expect(pages().lights.map(({ mark }: { mark?: string }) => mark)).toEqual(
    expect.arrayContaining(['1', '2']),
  );
  await press('Listen');
  expect(mockReader.listen).toHaveBeenCalled();
  expect(mockHeard.at(-1)!.map(({ text }) => text)).toEqual([
    'ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN AND THEN IT ENDS HERE.',
    'one two three four five six seven eight nine ten and then it ends here.',
  ]);

  // The next pages come in while it reads, and the page goes along until the player scrolls.
  Object.assign(mockReader, { isOn: true, state: 'playing', index: 1 });
  await act(async () => pages().onPlace({ nativeEvent: { page: 4, within: 0, of: 9 } }));
  await act(async () => void (await jest.advanceTimersByTimeAsync(10)));
  expect(mockHeard.at(-1)!.at(-1)!.text).toBe('Page 5 says this.');
  expect(mockAsked.at(-1)).toMatchObject(['show', 3, { page: 3 }]);
  await act(async () => pages().onDrag());
  await press('Go to the voice');
  await touch(4, 60, 104);
  expect(mockReader.playFrom).toHaveBeenCalledWith(2);
  Object.assign(mockReader, { isOn: false, state: 'idle', index: 0 });
});

it('shows two pages beside each other only where they fit, and remembers it', async () => {
  await open(951, 669);
  await press('Two pages');
  expect(pages().isSpread).toBe(true);
  expect(onPlace).toHaveBeenLastCalledWith({ in: 'pdf', page: 3, of: 9, within: 0.5, isSpread: true });
  await press('One page');
  expect(onPlace).toHaveBeenLastCalledWith({ in: 'pdf', page: 3, of: 9, within: 0.5, isSpread: false });
  await act(async () => screen.unmount());
  await open(390, 844);
  expect(screen.queryByRole('button', { name: 'Two pages' })).toBeNull();
});
