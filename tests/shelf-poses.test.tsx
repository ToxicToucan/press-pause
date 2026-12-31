/** How games stand on Home's shelves while that is being saved. */

import { act, renderHook } from '@testing-library/react-native';

import type { Placement } from '@/domain/shelves/shelf';
import { useShelfPoses } from '@/state/shelf-poses';

const mockTurn = jest.fn();
const mockSaved: Placement[] = [];
jest.mock('@/state/journal-context', () => ({ useJournal: () => ({ shelves: { turn: mockTurn } }) }));
jest.mock('@/state/records', () => ({ usePlacements: () => mockSaved }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('keeps showing a second turn when the first one is done', async () => {
  mockTurn.mockImplementation(async () => undefined);
  const { result } = await renderHook(() => useShelfPoses(() => undefined));
  const pose = () => result.current!.of('playing')('a');
  const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  await act(async () => result.current!.stand('playing', ['a'], 'spine'));
  await wait(900);
  await act(async () => result.current!.stand('playing', ['a'], 'lying'));
  await wait(200);
  // The first is done by now. What is saved still says cover here, as while a slow save goes on.
  expect(pose()).toBe('lying');
  await wait(1000);
  expect(pose()).toBe('cover');
});
