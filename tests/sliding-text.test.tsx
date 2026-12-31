import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SlidingTextOverPages } from '@/components/ui/sliding-text';
import { queueTitle, showNextSoon, slideNow, type Slider } from '@/state/title-queue';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const later = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/** A text that takes a second, and writes down when it starts. */
function slider(words: string, log: string[], isInSight = () => true): Slider {
  return {
    words,
    isInSight: async () => isInSight(),
    slide: () => {
      log.push(words);
      return new Promise((resolve) => setTimeout(resolve, 1000));
    },
  };
}

it('slides one text after another, and each of them once', async () => {
  const log: string[] = [];
  queueTitle(slider('one', log));
  queueTitle(slider('two', log));
  expect(log).toEqual([]);
  await later(900);
  expect(log).toEqual(['one']);
  await later(5000);
  expect(log).toEqual(['one', 'two']);
  // The same title on another page, or after scrolling back to it.
  queueTitle(slider('one', log));
  await later(5000);
  expect(log).toEqual(['one', 'two']);
});

it('waits until a text is in sight, and forgets one that is gone', async () => {
  const log: string[] = [];
  let isInSight = false;
  queueTitle(slider('far down', log, () => isInSight));
  queueTitle(slider('gone', log))();
  await later(5000);
  expect(log).toEqual([]);
  isInSight = true;
  showNextSoon();
  await later(900);
  expect(log).toEqual(['far down']);
  await later(5000);
});

it('goes first when it is touched, also a second time', async () => {
  const log: string[] = [];
  const touched = slider('touched', log);
  const leave = queueTitle(touched);
  await later(3000);
  slideNow(touched);
  slideNow(touched);
  expect(log).toEqual(['touched', 'touched']);
  // Taken away in the middle, so the next one may go.
  leave();
  queueTitle(slider('after it', log));
  await later(900);
  expect(log).toEqual(['touched', 'touched', 'after it']);
  await later(5000);
});

it('says its words once, and only one that is cut off moves', async () => {
  await render(<SlidingTextOverPages>A title that is far too long</SlidingTextOverPages>);
  // The second copy is the one that slides, and VoiceOver never meets it.
  const shown = screen.getByText('A title that is far too long');
  expect(shown.props.numberOfLines).toBe(1);
  const [, whole] = screen.getAllByText('A title that is far too long', { includeHiddenElements: true });
  const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 20 } } });
  await fireEvent(shown.parent!, 'layout', layout(200));
  await fireEvent(whole, 'layout', layout(150));
  await screen.rerender(<SlidingTextOverPages touched>A title that is far too long</SlidingTextOverPages>);
  expect(shown).not.toHaveStyle({ opacity: 0 });

  await screen.rerender(<SlidingTextOverPages>A title that is far too long</SlidingTextOverPages>);
  await fireEvent(whole, 'layout', layout(284));
  await screen.rerender(<SlidingTextOverPages touched>A title that is far too long</SlidingTextOverPages>);
  expect(shown).toHaveStyle({ opacity: 0 });
  // Two seconds there, a moment at the end, and back to rest.
  await later(6000);
  expect(shown).not.toHaveStyle({ opacity: 0 });

  await screen.rerender(<SlidingTextOverPages holds>A title that is far too long</SlidingTextOverPages>);
  await screen.rerender(
    <SlidingTextOverPages holds touched>
      A title that is far too long
    </SlidingTextOverPages>,
  );
  expect(shown).not.toHaveStyle({ opacity: 0 });
});
