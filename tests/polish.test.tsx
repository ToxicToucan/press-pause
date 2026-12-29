import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
const mockBrowse = jest.fn(async (_url: string) => ({}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (url: string) => mockBrowse(url) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

it('leaves out of a row what its page says already, and keeps the rest', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id: placeId } = await journal.places
    .add(gameId, { name: 'Mill', parentId: null, notes: null })
    .then((id) => ({ id }));
  const find = { ...blankEntry, gameId, kind: 'discovery', placeId } as const;
  await journal.entries.add({ ...find, text: '# Brass gear\n\nStill warm', discoveryType: 'item' });
  await journal.entries.add({ ...find, text: 'Rusty key', discoveryType: 'keyItem' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=item` });
  await screen.findByRole('button', { name: /^Brass gear\sStill warm\. Mill/ });
  screen.getByRole('button', { name: /^Rusty key\. Key item · Mill/ });
  await act(async () => app.unmount());

  const place = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/place/${placeId}` });
  await screen.findByRole('button', { name: /^Brass gear\sStill warm\. Item/ });
  expect(screen.queryByRole('button', { name: /Item · Mill/ })).toBeNull();
  await act(async () => place.unmount());
});

it('shows what was written last before anything is typed in search', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id: otherId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: '# Old mill\n\nIt hums' });
  await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'todo',
    text: 'Find the bells',
    steps: [{ id: null, text: 'Bell one', optional: false }],
  });
  await journal.people.add(otherId, { ...blankPerson, name: 'Mara' });
  const secret = await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'The king did it' });
  await journal.hidden.set(gameId, 'entry', secret.id, { parts: ['text'], label: null });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/search?game=${gameId}` });
  await screen.findByRole('button', { name: /^Find the bells, / });
  screen.getByRole('button', { name: /^Old mill, / });
  expect(screen.queryByText(/Bell one|The king|Mara/)).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'All games' }));
  await screen.findByRole('button', { name: /^Mara, Character · Tidewatch · / });
  await fireEvent.changeText(screen.getByLabelText('Search your journal'), 'hums');
  await waitFor(() => expect(screen.queryByText('Lately')).toBeNull());
  await fireEvent.changeText(screen.getByLabelText('Search your journal'), '');
  expect(await screen.findByText('Lately')).toBeTruthy();
  await fireEvent.press(await screen.findByRole('button', { name: /^Mara/ }));
  await waitFor(() => expect(app.getPathname()).toMatch(/person/));
  await act(async () => app.unmount());
});

it('hides all of a note with one tap, and shows the parts only to who wants to pick', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id } = await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'The king did it' });
  const page = `/game/${gameId}/hide?kind=entry&record=${id}`;

  let app = await renderRouter('./src/app', { initialUrl: page });
  await screen.findByRole('radio', { name: 'All of it', checked: true });
  expect(screen.queryByRole('checkbox', { name: 'What it says' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Only some parts' }));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'What it says', checked: true }));
  await fireEvent.press(screen.getByRole('button', { name: 'Hide' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}`));
  await act(async () => app.unmount());
  const some = (await journal.hidden.find('entry', id))!.parts;
  expect(some).not.toContain('text');
  expect(some).toContain('details');

  // A page about something with only some parts hidden opens with those.
  app = await renderRouter('./src/app', { initialUrl: page });
  await screen.findByRole('checkbox', { name: 'What it says', checked: false });
  await fireEvent.press(screen.getByRole('radio', { name: 'All of it' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Hide' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}`));
  await act(async () => app.unmount());
  expect((await journal.hidden.find('entry', id))!.parts).toContain('text');
  await journal.close();
});

it('brings a form back with what was typed after Cancel, and says nothing when nothing was', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const press = async (name: string) =>
    fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
  const back = () => waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));

  await press('+ To-do');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/write`));
  await press('Cancel');
  await back();
  expect(screen.queryByText('Not saved')).toBeNull();

  await press('+ To-do');
  const words = (await screen.findAllByLabelText('To-do text')).at(-1)!;
  await fireEvent.changeText(words, 'Bring gold to the ferryman');
  await press('Cancel');
  await back();
  await screen.findByText('Not saved');
  await press('Go back to it');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/write`));
  expect(app.getSearchParams().kind).toBe('todo');
  await screen.findByDisplayValue('Bring gold to the ferryman');
  await press('Save');
  await back();
  await screen.findByText('Bring gold to the ferryman');

  // Without a tap on the message, a new form is empty.
  await press('+ To-do');
  await fireEvent.changeText(
    (await screen.findAllByLabelText('To-do text')).at(-1)!,
    'Never mind',
  );
  await press('Cancel');
  await back();
  await press('+ To-do');
  await screen.findAllByLabelText('To-do text');
  expect(screen.queryByDisplayValue('Never mind')).toBeNull();
  await act(async () => app.unmount());
});

it('finds something in a long list of deleted things, and never leaves the search on out of sight', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  for (const name of ['Ada', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal']) {
    await journal.people.remove(await journal.people.add(gameId, { ...blankPerson, name }));
  }
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/deleted' });
  await fireEvent.changeText(await screen.findByLabelText('Find in Deleted'), 'gus');
  await waitFor(() => expect(screen.queryByText('Ada')).toBeNull());
  // It would mean everything, not only what was found.
  expect(screen.queryByRole('button', { name: 'Delete all of it forever' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore Gus' }));
  await screen.findByText('Nothing matches.');
  await fireEvent.changeText(screen.getByLabelText('Find in Deleted'), '');
  await screen.findByText('Ada');
  await act(async () => app.unmount());
});

it('finds a room in a long list of places, and says what it is in', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const add = (name: string, parentId: string | null = null) =>
    journal.places.add(gameId, { name, parentId, notes: null });
  const castle = await add('Castle');
  await add('East Hall', castle);
  for (const name of ['Mill', 'Pier', 'Ruins', 'Shed', 'Tower', 'Well']) await add(name);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=place` });
  await fireEvent.changeText(await screen.findByLabelText('Find in Places'), 'hall');
  await screen.findByRole('button', { name: 'East Hall, In Castle' });
  expect(screen.queryByRole('button', { name: 'Mill' })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Find in Places'), '');
  await screen.findByRole('button', { name: 'Mill' });
  screen.getByRole('button', { name: 'East Hall' });
  await act(async () => app.unmount());
});

it('finds a game to line up by its name, and says what to do in an empty journal', async () => {
  const empty = await renderRouter('./src/app', { initialUrl: '/up-next' });
  await screen.findByRole('button', { name: 'Add a game' });
  await act(async () => empty.unmount());

  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  for (let number = 1; number <= 40; number += 1) await journal.games.add({ title: `Tidewatch ${number}` });
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/up-next' });
  await fireEvent.changeText(await screen.findByLabelText('Find a game'), 'lantern');
  await waitFor(() => expect(screen.queryByText(/^Tidewatch/)).toBeNull());
  await fireEvent.press(screen.getByRole('button', { name: 'Add Lantern Hollow to Up next' }));
  expect((await screen.findAllByRole('button', { name: /^Add Tidewatch/ })).length).toBeGreaterThan(5);
  await act(async () => app.unmount());
  const after = await openJournal(openNodeDriver(path()), fakeTools());
  expect((await after.games.find(id))?.queuePosition).not.toBeNull();
  await after.close();
});

it('offers what was finished in a session for its note', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.playTime.start(gameId);
  const { id } = await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Find the key' });
  await journal.entries.setDone(id, true);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/stop?ended=running` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Session notes' }));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Find the key' }));
  screen.getByDisplayValue('Find the key');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Find the key' }));
  expect(screen.queryByDisplayValue('Find the key')).toBeNull();
  await act(async () => app.unmount());
});

it('shows the words of a web search first, and sends only what is in the box', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id } = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'note',
    text: 'Old mill',
    details: 'The king did it',
  });
  await journal.hidden.set(gameId, 'entry', id, { parts: ['details'], label: null });

  let app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/read?entry=${id}` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Search web' }));
  const box = await screen.findByLabelText('Words to search for');
  expect(box.props.value).toBe('Lantern Hollow Old mill');
  expect(mockBrowse).not.toHaveBeenCalled();
  await fireEvent.changeText(box, 'old mill & bells');
  await fireEvent.press(screen.getByRole('button', { name: 'Search Google' }));
  expect(mockBrowse.mock.calls).toEqual([['https://www.google.com/search?q=old%20mill%20%26%20bells']]);
  await act(async () => app.unmount());

  // Shown once is still hidden, so its words don't leave the app.
  await journal.hidden.set(gameId, 'entry', id, { parts: ['text'], label: null });
  await journal.close();
  app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/read?entry=${id}` });
  await fireEvent.press(await screen.findByRole('button', { name: /^Show once/ }));
  await screen.findAllByText('Old mill');
  expect(screen.queryByRole('button', { name: 'Search web' })).toBeNull();
  await act(async () => app.unmount());
});
