import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Keyboard } from 'react-native';

import { blankEntry, openNotes, sortEntries, type Entry, type EntryDetails } from '@/domain/entry';
import { buildRecap } from '@/domain/recap';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));
const last = async (role: 'button' | 'checkbox' | 'radio', name: string | RegExp) =>
  (await screen.findAllByRole(role, { name })).at(-1)!;
const press = async (name: string | RegExp) => fireEvent.press(await last('button', name));
const tick = async (name: string) => fireEvent.press(await last('checkbox', name));
const choose = async (name: string) => fireEvent.press(await last('radio', name));
const type = async (label: string, text: string) =>
  fireEvent.changeText((await screen.findAllByLabelText(label)).at(-1)!, text);

async function start(url = '') {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}${url}` });
  const back = () => waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  return { id, app, back };
}

async function written(gameId: string) {
  const journal = await open('later');
  const entries = await journal.entries.list(gameId);
  await journal.close();
  return entries;
}

it('puts pinned and unsolved notes first, and what was set aside last', () => {
  const entry = (text: string, details: Partial<Entry> = {}) =>
    ({ ...blankEntry, kind: 'discovery', text, doneAt: null, createdAt: '2026-01-01', ...details }) as Entry;
  const sorted = {
    notes: [entry('Plain', { kind: 'note' }), entry('Kept', { kind: 'note', pinned: true })],
    facts: [entry('4172', { discoveryType: 'code' })],
    discoveries: [
      entry('Moon dial', { discoveryType: 'puzzle' }),
      entry('Loose brick', { discoveryType: 'puzzle', stage: 'aside' }),
    ],
    todos: [],
    finished: [],
  };
  const order = openNotes(sorted).map(({ text }) => text);
  expect(order.slice(0, 2)).toEqual(['Kept', 'Moon dial']);
  expect(order.at(-1)).toBe('Loose brick');
  expect(order).toHaveLength(5);
});

it('takes a name from what was filled in when the first box is empty', async () => {
  const { id, app, back } = await start();
  await press('+ To-do');
  expect(await last('button', 'Save')).toBeDisabled();
  await tick('Count');
  await type('Count what?', 'Seashells');
  await press('Save');
  await back();
  await press('+ To-do');
  await tick('Add steps');
  await type('Step 1', 'Find the crank');
  await press('+ Step');
  await type('Step 2', 'Open the gate');
  await press('Save');
  await back();
  await act(async () => app.unmount());
  const entries = await written(id);
  expect(
    entries
      .filter(({ parentId }) => !parentId)
      .map(({ text }) => text)
      .sort(),
  ).toEqual(['Find the crank', 'Seashells']);
});

it('changes the category of a saved note, and keeps what was written in it', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const note = await journal.entries.add({ gameId: id, kind: 'note', text: 'Bell by the pier' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/write?entry=${note.id}` });
  await choose('Puzzle');
  await type('What it needs', 'A rope');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await act(async () => app.unmount());
  const [puzzle] = await written(id);
  expect(puzzle).toMatchObject({ kind: 'discovery', discoveryType: 'puzzle', needs: 'A rope' });

  // Back to General it still says what it needs, so it can still be solved.
  const again = await renderRouter('./src/app', { initialUrl: `/game/${id}/write?entry=${note.id}` });
  await choose('General');
  await press('Save');
  await waitFor(() => expect(again.getPathname()).toBe(`/game/${id}`));
  await act(async () => again.unmount());
  const [misc] = await written(id);
  expect(misc).toMatchObject({ kind: 'discovery', discoveryType: null, needs: 'A rope' });
});

it('remembers the category of a draft, and keeps drafts of notes and to-dos apart', async () => {
  const { id, app } = await start('/write');
  await type('Note text', 'Moon di');
  await choose('Puzzle');
  // As when the phone closes the app.
  await act(async () => app.unmount());
  const again = await renderRouter('./src/app', { initialUrl: `/game/${id}/write?kind=todo` });
  expect((await screen.findByLabelText('To-do text')).props.value).toBe('');
  await act(async () => again.unmount());
  await renderRouter('./src/app', { initialUrl: `/game/${id}/write` });
  expect((await screen.findByLabelText('Note text')).props.value).toBe('Moon di');
  expect(await last('radio', 'Puzzle')).toBeChecked();
  await act(async () => screen.unmount());
});

it('moves steps, in the form and in the Journal, with Undo', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const steps = ['Red gem', 'Blue gem', 'Green gem'].map((text) => ({ id: null, text, optional: false }));
  const goal = await journal.entries.add({ gameId: id, kind: 'todo', text: 'Open the tower', steps });
  const names = async (from: typeof journal) =>
    (await from.entries.find(goal.id))!.steps.map(({ text }) => text);
  const [red, blue, green] = goal.steps.map((step) => step.id);
  // Steps it doesn't know are left out, and ones that weren't named stay at the end.
  await journal.entries.orderSteps(goal.id, [green, 'nobody', red]);
  expect(await names(journal)).toEqual(['Green gem', 'Red gem', 'Blue gem']);
  await journal.entries.orderSteps(goal.id, [red, blue, green]);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const shown = () => screen.getAllByRole('checkbox', { name: /^Finished: .* gem$/ });
  const labels = () => shown().map((box) => box.props.accessibilityLabel.replace(/^Finished: /, ''));
  await screen.findAllByRole('checkbox', { name: 'Finished: Green gem' });
  await fireEvent(shown().at(-1)!, 'accessibilityAction', { nativeEvent: { actionName: 'Move up' } });
  expect(await screen.findByText('Moved “Green gem”')).toBeTruthy();
  await waitFor(() => expect(labels()).toEqual(['Red gem', 'Green gem', 'Blue gem']));
  await press('Undo');
  await waitFor(() => expect(labels()).toEqual(['Red gem', 'Blue gem', 'Green gem']));

  await press(/^Open the tower/);
  await press('Edit');
  await press('More for step 1');
  await press('Move down');
  expect((await screen.findByLabelText('Step 1')).props.value).toBe('Blue gem');
  await press('More for step 3');
  await press('Delete step');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/read`));
  await act(async () => app.unmount());
  const after = await open('later');
  expect(await names(after)).toEqual(['Blue gem', 'Red gem']);
  // They are the same steps as before, not new ones.
  expect((await after.entries.find(goal.id))!.steps.map((step) => step.id)).toEqual([blue, red]);
  await after.close();
});

it('has Game notes and General on the Notes tab, which shut and fill the page like every box', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ gameId: id, kind: 'note', text: 'The bell rings twice' });
  await journal.close();
  // The address General had when it was a tab of its own.
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}?tab=misc` });
  expect(await screen.findByRole('tab', { name: /^Notes/, selected: true })).toBeTruthy();
  expect(await screen.findByPlaceholderText('Write anything.')).toBeTruthy();
  expect(await screen.findByText('The bell rings twice')).toBeTruthy();
  await press('Minimize Game notes');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Open Game notes' })).toBeTruthy());
  await act(async () => app.unmount());
  const after = await open('later');
  expect((await after.settings.get('closedBoxes')) ?? '').toContain('notes.pad');
  await after.close();
});

it('keeps an older discovery without a category open while something about it is', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const add = (text: string, details: Partial<EntryDetails> = {}) =>
    journal.entries.add({ ...blankEntry, gameId, kind: 'discovery', text, ...details });
  const crank = await add('Rusty crank');
  await add('Round hatch', { clues: [{ kind: 'clue', text: 'It hums' }] });
  await add('Dry well', { needs: 'A rope' });
  await add('Old lift', { discoveryIds: [crank.id] });
  await add('Quiet bell', { stage: 'investigating' });
  await add('Far gate', { needsReturn: true });
  const unsolved = ['Dry well', 'Far gate', 'Old lift', 'Quiet bell', 'Round hatch'];
  const entries = await journal.entries.list(gameId);
  expect(
    sortEntries(entries)
      .discoveries.map(({ text }) => text)
      .sort(),
  ).toEqual(unsolved);
  // Each on its own, because the recap names only a few of many.
  for (const entry of entries) {
    const lines = buildRecap([], [entry]).sections.flatMap(({ id, lines }) =>
      id === 'elsewhere' ? lines.map(({ text }) => text) : [],
    );
    expect(lines).toEqual(unsolved.includes(entry.text) ? [entry.text] : []);
  }
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=notes` });
  for (const text of unsolved) expect(await last('button', `Solved: ${text}`)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Solved: Rusty crank' })).toBeNull();
  expect(screen.getByText('Needs: A rope')).toBeTruthy();
  await act(async () => app.unmount());
});

/** The box of Quick add. The button that says Note comes after it. */
const note = async (text: string) => fireEvent.changeText((await screen.findAllByLabelText('Note'))[0], text);

/** Two games that are being played, so that both can be picked in Quick add. */
async function quickAdd() {
  const journal = await open();
  const ids: string[] = [];
  for (const title of ['Tidewatch', 'Lantern Hollow']) {
    const { id } = await journal.games.add({ title });
    await journal.games.setStatus(id, { playState: 'playing' });
    ids.push(id);
  }
  await journal.close();
  return {
    ids,
    app: await renderRouter('./src/app', { initialUrl: '/inbox' }),
  };
}

it('offers steps and a count for a to-do in Quick add, and saves without them too', async () => {
  const { ids, app } = await quickAdd();
  await choose('Tidewatch');
  expect(screen.queryByRole('checkbox', { name: 'Add steps' })).toBeNull();
  await choose('To-do');
  await note('Ask the ferryman');
  await press('Save');
  expect(await screen.findByText('Saved to Tidewatch, To-do')).toBeTruthy();

  // The next one starts without anything picked.
  expect(await last('checkbox', 'Add steps')).not.toBeChecked();
  expect(await last('button', 'Save')).toBeDisabled();
  await note('Open the tower');
  await tick('Add steps');
  await type('Step 1', 'Red gem');
  await press('+ Step');
  await type('Step 2', 'Blue gem');
  await press('Save');
  await waitFor(() => expect(screen.getAllByLabelText('Note')[0].props.value).toBe(''));
  await tick('Count');
  await type('Count what?', 'Seashells');
  await type('So far', '12');
  await type('Out of', '50');
  await press('Save');
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Count' })).not.toBeChecked());
  await act(async () => app.unmount());
  const saved = (await written(ids[0])).filter(({ parentId }) => !parentId);
  expect(saved.map(({ kind }) => kind)).toEqual(['todo', 'todo', 'todo']);
  const find = (text: string) => saved.find((entry) => entry.text === text);
  expect(find('Ask the ferryman')).toMatchObject({
    steps: [],
    counter: { count: null },
  });
  expect(find('Open the tower')?.steps.map(({ text }) => text)).toEqual(['Red gem', 'Blue gem']);
  expect(find('Seashells')).toMatchObject({
    counter: { count: 12, target: 50 },
  });
});

it('never loses steps in Quick add, whatever is picked after them', async () => {
  const { ids, app } = await quickAdd();
  await choose('Tidewatch');
  await choose('To-do');
  await note('Open the tower');
  await tick('Add steps');
  await type('Step 1', 'Red gem');
  // As when the phone closes the app.
  await act(async () => app.unmount());
  const again = await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect((await screen.findByLabelText('Step 1')).props.value).toBe('Red gem');
  await choose('No game yet');
  expect(await screen.findByText(/^Your steps will be saved as text/)).toBeTruthy();
  await choose('Lantern Hollow');
  expect((await screen.findByLabelText('Step 1')).props.value).toBe('Red gem');
  await choose('Note');
  expect(await screen.findByText(/^Your steps will be saved as text. Pick To-do/)).toBeTruthy();
  await choose('No game yet');
  await press('Save');
  expect(await screen.findByText('Saved to Quick add')).toBeTruthy();
  await act(async () => again.unmount());
  const journal = await open('later');
  expect(await journal.inbox.list()).toMatchObject([{ text: 'Open the tower\n- Red gem' }]);
  await journal.close();
  expect(await written(ids[0])).toEqual([]);
});

it('opens what was saved from the message about it, and leaves a deleted one alone', async () => {
  const { ids, app } = await quickAdd();
  await choose('Tidewatch');
  await note('Bell by the pier');
  await press('Save');
  await press('Open: Saved to Tidewatch, General');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${ids[0]}/read`));
  expect(await screen.findByText('Bell by the pier')).toBeTruthy();
  expect(screen.queryByText('Saved to Tidewatch, General')).toBeNull();
  await press('Delete');
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Open: / })).toBeNull();
});

/** Quick add with a session of Lantern Hollow on, and Tidewatch being played too. */
async function duringSession() {
  const journal = await open();
  const { id: other } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(other, { playState: 'playing' });
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.playTime.start(id);
  await journal.close();
  return {
    id,
    other,
    app: await renderRouter('./src/app', { initialUrl: '/inbox' }),
  };
}

it('starts Quick add with the game of the session, and keeps what the player picks instead', async () => {
  const { id, app } = await duringSession();
  expect(await last('radio', 'Lantern Hollow')).toBeChecked();
  await note('The lamp is out');
  await press('Save');
  expect(await screen.findByText('Saved to Lantern Hollow, General')).toBeTruthy();
  await choose('No game yet');
  await note('Call Sam');
  expect(await last('radio', 'No game yet')).toBeChecked();
  // As when the phone closes the app.
  await act(async () => app.unmount());
  const again = await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect(await last('radio', 'No game yet')).toBeChecked();
  await press('Save');
  expect(await screen.findByText('Saved to Quick add')).toBeTruthy();
  await act(async () => again.unmount());
  expect((await written(id)).map(({ text }) => text)).toEqual(['The lamp is out']);
});

it('leaves a note in Quick add alone when a session starts or ends after it', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  // An older draft, without a game, doesn't say whether that was picked.
  await journal.drafts.set('inbox', {
    text: 'Milk',
    gameId: null,
    category: 'note',
  });
  await journal.playTime.start(id);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect(await last('radio', 'No game yet')).toBeChecked();
  // Taken out again, nothing is left to protect, so the next visit starts with the session.
  await note('');
  expect(await last('radio', 'No game yet')).toBeChecked();
  await act(async () => app.unmount());
  const again = await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect(await last('radio', 'Lantern Hollow')).toBeChecked();
  await note('The lamp is out');
  await act(async () => again.unmount());
  const later = await open('later');
  await later.playTime.end(id);
  await later.close();
  await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect(await last('radio', 'Lantern Hollow')).toBeChecked();
  expect(screen.getAllByLabelText('Note')[0].props.value).toBe('The lamp is out');
  await act(async () => screen.unmount());
});

it('starts Quick add with a paused session only when it is the only one open', async () => {
  const { id, other, app } = await duringSession();
  await act(async () => app.unmount());
  const journal = await open('later');
  await journal.playTime.pause(id);
  await journal.close();
  const paused = await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect(await last('radio', 'Lantern Hollow')).toBeChecked();
  await act(async () => paused.unmount());
  const both = await open('both');
  await both.playTime.start(other);
  await both.playTime.pause(other);
  await both.close();
  await renderRouter('./src/app', { initialUrl: '/inbox' });
  expect(await last('radio', 'No game yet')).toBeChecked();
  await act(async () => screen.unmount());
});

it('keeps Save in reach above the keys in Quick add, without squeezing what is above it', async () => {
  const listen = jest.spyOn(Keyboard, 'addListener');
  const { ids } = await quickAdd();
  await choose('Tidewatch');
  expect(await screen.findByText('Goes to General, in the Notes tab.')).toBeTruthy();
  const tell = (name: string, height: number) =>
    act(async () => {
      for (const [event, told] of listen.mock.calls) {
        if (event === name) told({ endCoordinates: { screenX: 0, screenY: 0, width: 400, height } } as never);
      }
    });
  // The window of the tests is 1,334 points high, and this leaves as little as a closed iPhone Duo does.
  await tell('keyboardDidShow', 980);
  expect(screen.queryByText('Goes to General, in the Notes tab.')).toBeNull();
  expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(1);
  await fireEvent.changeText(screen.getAllByLabelText('Note')[0]!, 'The bell rings twice');
  await press('Save');
  await waitFor(() => expect(screen.getByRole('button', { name: /^Open: Saved to Tidewatch/ })).toBeTruthy());
  await tell('keyboardDidHide', 0);
  expect(await screen.findByText('Goes to General, in the Notes tab.')).toBeTruthy();
  expect((await written(ids[0]!)).map(({ text }) => text)).toEqual(['The bell rings twice']);
  listen.mockRestore();
});
