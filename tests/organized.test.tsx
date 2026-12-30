/** What is used most in front: the More box, tabs that wait, the View menu and the guide read last. */

import { aboutControls } from '@/domain/pictures/photo';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
// The list opens under its button, which has no place on a screen here. So each choice is a button of its own.
jest.mock('@/components/ui/dropdown', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Button } = jest.requireActual<typeof import('@/components/ui/button')>('@/components/ui/button');
  return {
    Dropdown: ({
      label,
      options,
      onChange,
    }: {
      label: string;
      options: { id: string; label: string }[];
      onChange: (id: string) => void;
    }) =>
      options.map((option) =>
        createElement(Button, {
          key: option.id,
          label: `${label}, ${option.label}`,
          onPress: () => onChange(option.id),
        }),
      ),
  };
});
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

let count = 0;
async function withJournal<T>(work: (journal: Journal) => Promise<T>): Promise<T> {
  const journal = await openJournal(openNodeDriver(path()), fakeTools(`o${++count}`));
  const result = await work(journal);
  await journal.close();
  return result;
}
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.press(await button(name));
const whole = { personId: null, placeId: null, entryId: null };

it('brings Photos onto the page with the first one, and leaves it in More until then', async () => {
  const { id } = await withJournal((journal) => journal.games.add({ title: 'Tidewatch' }));
  let app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await button('Open Photos, None yet');
  await button('Open Maps, None yet');
  expect(await button("Open Status, Haven't started")).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Minimize Photos' })).toBeNull();
  await act(async () => app.unmount());

  await withJournal((journal) => journal.photos.add(id, whole, { data: 'YQ==', width: 4, height: 3 }));
  app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await button('Minimize Photos');
  expect(screen.queryByRole('button', { name: /^Open Photos/ })).toBeNull();
  await act(async () => app.unmount());
});

it('says in More that there is only a photo of the controls', async () => {
  const { id } = await withJournal((journal) => journal.games.add({ title: 'Tidewatch' }));
  await withJournal((journal) =>
    journal.photos.add(id, aboutControls, { data: 'YQ==', width: 4, height: 3 }),
  );
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await button('Open Controls, 1 photo');
  await act(async () => app.unmount());
});

it('keeps a box from More on the page, with Undo', async () => {
  const { id } = await withJournal((journal) => journal.games.add({ title: 'Tidewatch' }));
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press(/^Open Status/);
  await press('Keep on the page');
  await screen.findByText('Status stays on the page now');
  await button('Minimize Status');
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Open Status/ })).toBeNull());
  await press('Undo');
  await button(/^Open Status/);
  await act(async () => app.unmount());
});

it('starts a tab that waits, and opens it at once', async () => {
  const { id } = await withJournal((journal) => journal.games.add({ title: 'Tidewatch' }));
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByRole('tab', { name: 'Notes' });
  expect(screen.queryByRole('tab', { name: 'Characters' })).toBeNull();
  await press('Choose tabs');
  await press('+ Characters');
  const tab = await screen.findByRole('tab', { name: 'Characters' });
  expect(tab.props.accessibilityState).toMatchObject({ selected: true });
  expect(app.getPathname()).toBe(`/game/${id}`);
  await act(async () => app.unmount());
});

it('says on Home when only some games are listed, and which guide was read last', async () => {
  const id = await withJournal(async (journal) => {
    const game = await journal.games.add({ title: 'Tidewatch' });
    await journal.games.setStatus(game.id, { playState: 'playing' });
    await journal.games.add({ title: 'Glass Orchard' });
    const url = 'pdf:' + 'ab'.repeat(32);
    const guide = { kind: 'guide', url, label: 'Lantern puzzles', language: null, start: null } as const;
    await journal.links.add(game.id, guide, whole, false);
    return game.id;
  });
  let app = await renderRouter('./src/app', { initialUrl: '/' });
  await press('View');
  await press('Show, Playing');
  await press('Only Playing. Show all games');
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Only / })).toBeNull());
  // Nobody has read in it yet.
  expect(screen.queryByRole('button', { name: /^Guide: / })).toBeNull();
  await act(async () => app.unmount());

  await withJournal(async (journal) => {
    const [link] = await journal.links.list(id);
    await journal.links.keepPlace(link.id, { in: 'pdf', page: 3, of: 9 });
  });
  app = await renderRouter('./src/app', { initialUrl: '/' });
  await press(/^Guide: Lantern puzzles, .*3/);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/guide`));
  await act(async () => app.unmount());
});
