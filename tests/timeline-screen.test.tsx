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
  await press('View');
  await fireEvent.press(screen.getByRole('radio', { name: 'List, oldest first' }));
  await waitFor(() => expect(titles()).toEqual(['Note 1. General', 'Note 2. General', 'Note 3. General']));

  await fireEvent.press(screen.getByRole('radio', { name: 'Sessions' }));
  await waitFor(() => expect(titles()).toEqual([]));
  expect(screen.getByRole('button', { name: /Got into the castle/ })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
  await press('Note 2. General');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/read`));
});

it('takes events of the player on both timelines, and keeps the story in order', async () => {
  const id = await start(1);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/timeline` });
  const events = () =>
    screen
      .queryAllByRole('button', { name: /flood|war|calm/ })
      .map(({ props }) => props.accessibilityLabel as string);
  const write = async (what: string, when?: string) => {
    await press('+ Event');
    await fireEvent.changeText(await screen.findByLabelText('What happened?'), what);
    if (when) await fireEvent.changeText(screen.getByLabelText('When, in the game'), when);
    await press('Save');
    await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/timeline`));
  };
  await screen.findByRole('radio', { name: 'What you did' });
  await write('A calm day');
  await waitFor(() => expect(events()).toEqual([expect.stringContaining('A calm day')]));

  await fireEvent.press(screen.getByRole('radio', { name: 'The story' }));
  await screen.findByText(/Nothing here yet/);
  await write('The flood', 'Year 988');
  await write('The war', 'Year 1012');
  await write('The calm', 'Year 990');
  await waitFor(() =>
    expect(events()).toEqual(['Year 988. The flood', 'Year 990. The calm', 'Year 1012. The war']),
  );
  expect(app.getSearchParams()).toMatchObject({ view: 'story' });

  const calm = screen.getByRole('button', { name: 'Year 990. The calm' });
  await act(async () => fireEvent(calm, 'accessibilityAction', { nativeEvent: { actionName: 'Move up' } }));
  await waitFor(() => expect(events()[0]).toBe('Year 990. The calm'));
  await act(async () =>
    fireEvent(screen.getByRole('button', { name: 'Year 990. The calm' }), 'accessibilityAction', {
      nativeEvent: { actionName: 'Delete' },
    }),
  );
  await waitFor(() => expect(events()).toHaveLength(2));
  await press('Undo');
  await waitFor(() => expect(events()[0]).toBe('Year 990. The calm'));

  await fireEvent.press(screen.getByRole('button', { name: 'Year 988. The flood' }));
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
  await press('View');
  expect(screen.getByRole('radio', { name: 'List, oldest first' })).toBeChecked();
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

it('runs sideways, remembers it, and goes back to the list at a day', async () => {
  const id = await start(3);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/timeline` });
  await waitFor(() => expect(titles()).toHaveLength(3));
  await press('View');
  await fireEvent.press(screen.getByRole('radio', { name: 'Sideways' }));
  const layOut = async () =>
    act(async () =>
      fireEvent(await screen.findByTestId('sideways'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 800, height: 500 } },
      }),
    );
  await layOut();
  // First to last, whatever the order of the list is.
  await waitFor(() => expect(titles()).toEqual(['Note 1. General', 'Note 2. General', 'Note 3. General']));

  await fireEvent.press(screen.getByRole('radio', { name: 'Notes' }));
  await layOut();
  await waitFor(() => expect(titles()).toHaveLength(3));
  await press(/Mar 16.*Shows the whole day/);
  await waitFor(() => expect(titles()[0]).toBe('Note 3. General'));
  await press('View');
  await fireEvent.press(screen.getByRole('radio', { name: 'Sideways' }));

  await fireEvent.press(screen.getByRole('radio', { name: 'The story' }));
  await screen.findByText(/Nothing here yet/);
  await press('+ Event');
  await fireEvent.changeText(await screen.findByLabelText('What happened?'), 'The flood');
  await fireEvent.changeText(screen.getByLabelText('When, in the game'), 'Year 988');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/timeline`));
  await layOut();
  await press('Year 988. The flood');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/read`));
});
