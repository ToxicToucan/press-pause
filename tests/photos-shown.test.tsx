/** A picture shows, whoever reads it first. */

import { act, render, renderHook } from '@testing-library/react-native';
import { Activity, type PropsWithChildren } from 'react';

import { photoCode } from '@/domain/pictures/picture';
import { JournalContext } from '@/state/journal-context';
import { usePhoto } from '@/state/pictures/photos';
import type { Journal } from '@/storage/journal';

const findSmall = jest.fn(async (id: string) => ({ data: id, width: 3, height: 4, isSmall: true }));
const journal = { photos: { findSmall } } as unknown as Journal;
const wrapper = ({ children }: PropsWithChildren) => (
  <JournalContext value={journal}>{children}</JournalContext>
);
const show = async (id: string) => {
  const hook = await renderHook(() => usePhoto(photoCode(id), 'small'), { wrapper });
  await act(async () => undefined);
  return hook;
};

it('shows a cover that someone else read between drawing it and looking for it', async () => {
  const seen: (string | undefined)[] = [];
  function Shown() {
    const photo = usePhoto(photoCode('shared'), 'small');
    seen.push(photo?.uri);
    return null;
  }
  // React draws what is hidden, and only looks for its picture once it shows. That makes the gap a long one.
  const page = (mode: 'hidden' | 'visible') => (
    <Activity mode={mode}>
      <Shown />
    </Activity>
  );
  const { rerender } = await render(page('hidden'), { wrapper });
  expect(seen).toEqual([undefined]);
  await show('shared');
  await rerender(page('visible'));
  await act(async () => undefined);
  expect(seen.at(-1)).toContain('shared');
});
