import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

/** A game with `count` days, a week apart, and a session on the last. */
async function start(count = 3) {
  const clock = { now: new Date('2026-03-02T12:00:00') };
  let made = 0;
  const journal = await openJournal(openNodeDriver(path()), {
    now: () => clock.now,
    newId: () => `id-${++made}`,
    digest,
  });
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  for (let week = 1; week <= count; week++) {
    clock.now = new Date(2026, 2, 2 + week * 7, 12);
    await journal.entries.add({ ...blankEntry, kind: 'discovery', text: `Note ${week}`, gameId: id });
  }
  await journal.sessions.add({
    ...{ id: 's', gameId: id, place: null, doing: null, nextStep: 'Find the key', accomplished: null },
    ...{ notes: 'Got into the castle', playedAt: clock.now.toISOString(), minutes: 45 },
  });
  await journal.close();
  return id;
}

const titles = () =>
  screen.queryAllByRole('button', { name: /^Note \d+\./ }).map(({ props }) => props.accessibilityLabel);

it('opens from Recap, filters, turns around and opens what is tapped', async () => {
  const id = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/recap` });
  await press('Timeline');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/timeline`));
  await waitFor(() => expect(titles()).toEqual(['Note 3. General', 'Note 2. General', 'Note 1. General']));
  await press('Newest first');
  await waitFor(() => expect(titles()).toEqual(['Note 1. General', 'Note 2. General', 'Note 3. General']));

  await fireEvent.press(screen.getByRole('radio', { name: 'Sessions' }));
  await waitFor(() => expect(titles()).toEqual([]));
  expect(screen.getByRole('button', { name: /Got into the castle/ })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
  await press('Note 2. General');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/read`));
});

it('remembers the order', async () => {
  const id = await start();
  const journal = await openJournal(openNodeDriver(path()), {
    now: () => new Date(),
    newId: () => 'x',
    digest,
  });
  await journal.settings.set('timelineOrder', 'oldest');
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}/timeline` });
  await waitFor(() => expect(titles()[0]).toBe('Note 1. General'));
  expect(screen.getByRole('button', { name: 'Oldest first' })).toBeTruthy();
});

it('draws a long history bit by bit, and the strip steps through the days', async () => {
  const id = await start(30);
  await renderRouter('./src/app', { initialUrl: `/game/${id}/timeline` });
  await waitFor(() => expect(titles().length).toBeGreaterThan(0));
  await waitFor(() => expect(titles()).toHaveLength(30));
  const slider = screen.getByLabelText('Days');
  const before = slider.props.accessibilityValue.text;
  await act(async () =>
    fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } }),
  );
  expect(screen.getByLabelText('Days').props.accessibilityValue.text).not.toBe(before);
});
