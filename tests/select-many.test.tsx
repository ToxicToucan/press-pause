import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
type DropdownProps = {
  label: string;
  options: { id: string; label: string }[];
  onChange: (id: string) => void;
};
// The real one opens where its button is, and nothing has a place in tests.
jest.mock('@/components/ui/dropdown', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Dropdown: ({ label, options, onChange }: DropdownProps) =>
      options.map((option) => (
        <Text key={option.id} accessibilityRole="button" onPress={() => onChange(option.id)}>
          {`${label} ${option.label}`}
        </Text>
      )),
  };
});
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());

async function start(prepare: (journal: Journal, ids: string[]) => Promise<unknown>) {
  const journal = await open();
  const ids: string[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard', 'Paper Comet', 'Red Relay'])
    ids.push((await journal.games.add({ title })).id);
  await prepare(journal, ids);
  await journal.close();
  return { ids, app: await renderRouter('./src/app', { initialUrl: '/' }) };
}

const button = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const box = (name: string | RegExp) => screen.getByRole('checkbox', { name });
const tap = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('checkbox', { name }));

it('picks games on their shelves and gives them all a status, with one Undo', async () => {
  const { app } = await start((journal, ids) =>
    journal.games.setStatus(ids[0], { playState: 'playing', favorite: true }),
  );
  await button('View');
  await button('Select games');
  expect(screen.getByText('0 selected')).toBeTruthy();
  await tap(/^Tidewatch/);
  await tap(/^Red Relay/);
  await tap(/^Paper Comet/);
  await tap(/^Paper Comet/);
  expect(box(/^Tidewatch/)).toBeChecked();
  expect(box(/^Paper Comet/)).not.toBeChecked();
  expect(screen.getByText('2 selected')).toBeTruthy();

  await button('Change 2 games');
  // They differ, so nothing is lit.
  for (const name of ['Playing', "Haven't started"])
    expect(screen.getByRole('radio', { name })).not.toBeChecked();
  expect(box('Favorite')).not.toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'On hold' }));
  expect(await screen.findByText('2 games: On hold')).toBeTruthy();
  expect(await screen.findByLabelText('On hold, 2 games')).toBeTruthy();
  // Still picked, for a second change.
  expect(screen.getByText('2 selected')).toBeTruthy();
  await button('Undo');
  expect(await screen.findByLabelText('Playing, 1 game')).toBeTruthy();
  expect(screen.queryByLabelText(/^On hold/)).toBeNull();

  await button('Done');
  // On the stand, and its copy on the shelf.
  expect(await screen.findAllByRole('button', { name: /^Tidewatch/ })).toHaveLength(2);
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  await app.unmount();
});

it('takes a whole shelf or list, says what is out of sight, and empties after Delete', async () => {
  const { app } = await start((journal, ids) =>
    Promise.all(ids.slice(0, 2).map((id) => journal.games.setStatus(id, { playState: 'beaten' }))),
  );
  await button('View');
  await button('Select games');
  await button('Select all in Beaten');
  expect(screen.getByText('2 selected')).toBeTruthy();
  await button('Select none in Beaten');
  expect(screen.getByText('0 selected')).toBeTruthy();
  await button('Select all in Beaten');
  await button("Show Haven't started");
  expect(await screen.findByText('2 not in this list')).toBeTruthy();
  await button('Select all 2');
  expect(screen.getByText('4 selected')).toBeTruthy();
  await button('Change 4 games');
  await button('Delete');
  expect(await screen.findByText('Deleted 4 games')).toBeTruthy();
  await button('Undo');
  expect(await screen.findByRole('checkbox', { name: /^Red Relay/ })).not.toBeChecked();
  expect(screen.getByText('0 selected')).toBeTruthy();
  await app.unmount();
});

it('starts from the menu of a held game, in the list without covers', async () => {
  const { app } = await start((journal) => journal.settings.set('libraryView', 'list'));
  await button('More actions for Glass Orchard');
  await button('Select');
  expect(await screen.findByText('1 selected')).toBeTruthy();
  expect(box(/^Glass Orchard/)).toBeChecked();
  expect(screen.queryByRole('button', { name: /^More actions/ })).toBeNull();
  await tap(/^Tidewatch/);
  await button('Change 2 games');
  await fireEvent.press(box('Up next'));
  expect(await screen.findByText('Added 2 games to Up next')).toBeTruthy();
  // On for both now, so the same tap takes them out.
  await button('Change 2 games');
  expect(box('Up next')).toBeChecked();
  await fireEvent.press(box('Up next'));
  expect(await screen.findByText('Took 2 games out of Up next')).toBeTruthy();

  // Another tab is other work.
  await fireEvent.press(screen.getByRole('tab', { name: 'Options' }));
  await fireEvent.press(await screen.findByRole('tab', { name: 'Home' }));
  expect(await screen.findByRole('button', { name: 'View' })).toBeTruthy();
  expect(screen.queryByText(/selected$/)).toBeNull();
  await app.unmount();
});

it('files them in collections, and leaves the ones alone that were not tapped', async () => {
  const { ids, app } = await start(async ({ collections }, [tide, glass]) => {
    await collections.save(null, { name: 'Cozy', gameIds: [tide] });
    await collections.save(null, { name: 'Short', gameIds: [glass] });
  });
  await button('View');
  await button('Select games');
  await tap(/^Tidewatch/);
  await tap(/^Glass Orchard/);
  await button('Change 2 games');
  await button('Collections');
  expect(screen.getByRole('checkbox', { name: 'Short, 1 of 2 is in it' })).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await tap('Cozy, 1 of 2 is in it');
  await button('Save');
  expect(await screen.findByText('Changed collections for 2 games')).toBeTruthy();

  // A new one starts with them, and comes back to the same picks.
  await button('Change 2 games');
  await button('Collections');
  expect(box('Cozy')).toBeChecked();
  await button('New collection');
  await fireEvent.changeText(await screen.findByLabelText('Collection name'), 'Weekend');
  await button('Save');
  expect(await screen.findByText('Saved Weekend')).toBeTruthy();
  expect(await screen.findByText('2 selected')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  const inside = Object.fromEntries(
    (await after.collections.list()).map(({ name, gameIds }) => [name, [...gameIds].sort()]),
  );
  expect(inside).toEqual({
    Cozy: ids.slice(0, 2).sort(),
    Short: [ids[1]],
    Weekend: ids.slice(0, 2).sort(),
  });
  await after.close();
});

it('offers to try again when nothing could be saved', async () => {
  const { app } = await start(async () => undefined);
  await button('View');
  await button('Select games');
  await button('Select all 4');
  const driver = await mockOpen.mock.results.at(-1)!.value;
  const run = driver.run;
  driver.run = async () => {
    throw new Error('disk full');
  };
  await button('Change 4 games');
  await fireEvent.press(box('Favorite'));
  expect(await screen.findByText("That didn't save")).toBeTruthy();
  driver.run = run;
  await button('Try again');
  await waitFor(() => expect(screen.getByText('Added 4 games to favorites')).toBeTruthy());
  await app.unmount();
});

it('changes the collections of one held game, with Undo', async () => {
  const { ids, app } = await start(async ({ collections }, [first, second]) => {
    await collections.save(null, { name: 'Cozy', gameIds: [first, second] });
    await collections.save(null, { name: 'Short', gameIds: [] });
  });
  await fireEvent(
    (await screen.findAllByRole('button', { name: /^Tidewatch/ })).at(-1)!,
    'accessibilityAction',
    {
      nativeEvent: { actionName: 'menu' },
    },
  );
  await button('Collections');
  expect(await screen.findByText('For Tidewatch')).toBeTruthy();
  expect(box('Cozy')).toBeChecked();
  await tap('Cozy');
  await tap('Short');
  await button('Save');
  expect(await screen.findByText('Changed collections for Tidewatch')).toBeTruthy();
  const inside = async () => {
    const journal = await open();
    const lists = await journal.collections.list();
    await journal.close();
    return Object.fromEntries(lists.map(({ name, gameIds }) => [name, [...gameIds].sort()]));
  };
  expect(await inside()).toEqual({ Cozy: [ids[1]], Short: [ids[0]] });
  await button('Undo');
  await waitFor(async () => expect(await inside()).toEqual({ Cozy: ids.slice(0, 2).sort(), Short: [] }));
  await act(async () => app.unmount());
});
