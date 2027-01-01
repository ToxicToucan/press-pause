import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankPerson } from '@/domain/world/person';
import { rememberQuestions, toQuestions } from '@/domain/sessions/session-questions';
import { openJournal } from '@/storage/journal';
import { addSampleGame } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const type = async (label: string, text: string) =>
  fireEvent.changeText((await screen.findAllByLabelText(label)).at(-1)!, text);

it('goes through a whole evening of playing and is all there after a restart', async () => {
  const seeded = await open();
  await seeded.games.add({ title: 'Tidewatch' });
  await seeded.close();

  const app = await renderRouter('./src/app', { initialUrl: '/add-game' });
  await type('Game title', 'Lantern Hollow');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  const game = app.getPathname();
  const back = () => waitFor(() => expect(app.getPathname()).toBe(game));

  // A note, somewhere new and about someone new.
  await press('+ Note');
  await type('Note text', 'Weird door near waterfall');
  await press('Add place, people and more');
  await type('Place', 'Castle > East Hall');
  await type("Who it's about", 'Spider Faces');
  await press('Add “Spider Faces”');
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Spider Faces' })).toBeTruthy());
  await press('Save');
  await back();

  // A goal for them that counts, and finishes at the total.
  await press('+ To-do');
  await type('To-do text', 'Bring gold spiders');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Count' }));
  await type('So far', '9');
  await type('Out of', '10');
  await press('Save');
  await back();
  await press('Add 1 to Bring gold spiders');
  expect(await screen.findByText('Finished “Bring gold spiders”')).toBeTruthy();
  await press('Undo');
  expect(await screen.findByText('9 of 10')).toBeTruthy();

  // A checklist whose steps are ticked in place.
  await press('+ To-do');
  await type('To-do text', 'Open the tower');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Add steps' }));
  await type('Step 1', 'Red gem');
  await press('+ Step');
  await type('Step 2', 'Blue gem');
  await press('Save');
  await back();
  await fireEvent.press((await screen.findAllByRole('checkbox', { name: 'Finished: Red gem' })).at(-1)!);
  expect(await screen.findByText('1 of 2, 50%')).toBeTruthy();

  // Stopping for tonight.
  // A session with one new goal and one from the journal.
  await press('Add a goal');
  await waitFor(() => expect(app.getPathname()).toMatch(/goals$/));
  await type('New goal', 'Talk to Spider Faces');
  await press('Add another goal');
  await fireEvent.press((await screen.findAllByRole('checkbox', { name: 'Bring gold spiders' })).at(-1)!);
  await press('Save goals');
  await back();
  // It starts at once, and stays on the page.
  await press(/Start a session of Lantern Hollow/);
  await press(/Pause the session of Lantern Hollow/);
  await press(/Resume the session of Lantern Hollow/);
  // Goals can still be added while it is open.
  await press('Add a goal');
  await type('New goal', 'Count the lanterns');
  await press('Save goals');
  await back();
  await press(/End the session of Lantern Hollow/);
  await press('Session notes');
  await fireEvent.press((await screen.findAllByRole('checkbox', { name: 'Talk to Spider Faces' })).at(-1)!);
  expect(await screen.findByText('1 of 3')).toBeTruthy();
  await type('Type it', 'Ask the ferryman');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).not.toMatch(/stop$/));
  await act(async () => app.unmount());

  await renderRouter('./src/app', { initialUrl: `${game}/recap` });
  expect((await screen.findAllByText(/Ask the ferryman/)).length).toBeGreaterThan(0);
  expect(screen.getByText('9 of 10 · Today')).toBeTruthy();
  await screen.unmount();

  const journal = await open();
  const id = game.split('/')[2];
  const other = (await journal.games.list()).find(({ title }) => title === 'Tidewatch')!;
  expect((await journal.entries.list(id)).map(({ text }) => text).sort()).toEqual([
    'Blue gem',
    'Bring gold spiders',
    'Count the lanterns',
    'Open the tower',
    'Red gem',
    'Talk to Spider Faces',
    'Weird door near waterfall',
  ]);
  expect((await journal.people.list(id)).map(({ name }) => name)).toEqual(['Spider Faces']);
  for (const list of [journal.entries, journal.places, journal.people, journal.sessions]) {
    expect(await list.list(other.id)).toEqual([]);
  }
  await journal.close();
});

it('finds someone by their real name, and keeps goals when they are deleted', async () => {
  const journal = await open();
  const id = await addSampleGame(journal);
  // Search is only there once the list is too long to see at once.
  for (const name of ['The baker', 'The miller']) await journal.people.add(id, { ...blankPerson, name });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}?tab=person` });
  await type('Find by any name', 'mirelle');
  expect(screen.queryByRole('button', { name: /^Night Watch/ })).toBeNull();
  await press(/^Spider Faces/);
  expect(await screen.findByText('Bring gold spiders to Spider Faces')).toBeTruthy();
  expect(screen.getByText('17 gold spiders')).toBeTruthy();
  await press('Delete character');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await act(async () => app.unmount());

  const after = await open();
  const left = (await after.people.list(id)).map(({ name }) => name);
  expect(left).toContain('Night Watch');
  expect(left).not.toContain('Spider Faces');
  expect((await after.entries.list(id)).some(({ text }) => text.startsWith('Bring gold'))).toBe(true);
  await after.close();
});

it('removes the sample game and nothing else', async () => {
  const journal = await open();
  const mine = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ gameId: mine.id, kind: 'note', text: 'Mine' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/more' });
  await press('Add a sample game');
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  await act(async () => app.unmount());

  await renderRouter('./src/app', { initialUrl: '/more' });
  await press('Remove the sample game');
  expect(await screen.findByRole('button', { name: 'Add a sample game' })).toBeTruthy();
  await screen.unmount();

  const after = await open();
  expect((await after.games.list()).map(({ title }) => title)).toEqual(['Tidewatch']);
  expect((await after.entries.list(mine.id)).map(({ text }) => text)).toEqual(['Mine']);
  await after.close();
});

it('rates in half stars and keeps story and overall percent apart', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Open Progress and rating, Not set');
  await press('5 stars');
  expect((await screen.findAllByText('5 stars')).length).toBe(1);
  await press('5 stars');
  expect(await screen.findByText('4.5 stars')).toBeTruthy();
  await press('Change progress and review');
  await type('Story (%)', '147');
  await press('Save');
  expect(await screen.findByText(/Story needs a number from 0 to 100/)).toBeTruthy();
  await type('Story (%)', '100');
  await type('Overall (%)', '47,3');
  await type('Review', 'Odd and lovely');
  await press('Save');
  expect(await screen.findByText('47.3%')).toBeTruthy();
  await press('5 stars');
  expect(await screen.findByText('Not rated')).toBeTruthy();
  expect(screen.getByText('Odd and lovely')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.games.find(id)).toMatchObject({ story: 100, overall: 47.3, rating: null });
  await after.close();
});

it('counts from Home, speaks up once at the reminder and takes it all back with undo', async () => {
  const seeded = await open();
  const { id: gameId } = await seeded.games.add({ title: 'Lantern Hollow' });
  await seeded.entries.add({
    gameId,
    kind: 'todo',
    text: 'Gold spiders',
    pinned: true,
    counter: { count: 19, target: null, step: 1, unit: null, autoFinish: true },
    reminders: [{ id: null, at: 20, text: 'Return to Spider Faces' }],
  });
  await seeded.close();

  await renderRouter('./src/app', { initialUrl: '/' });
  await press('Open Pinned');
  expect(await screen.findByText('At 20: Return to Spider Faces')).toBeTruthy();
  await press('Add 1 to Gold spiders');
  expect(await screen.findByText(/^You reached 20\. Added/)).toBeTruthy();
  expect(await screen.findByRole('checkbox', { name: 'Finished: Return to Spider Faces' })).toBeTruthy();
  await press('Undo');
  await waitFor(() =>
    expect(screen.queryByRole('checkbox', { name: 'Finished: Return to Spider Faces' })).toBeNull(),
  );
  expect(await screen.findByText('19')).toBeTruthy();
});

it('turns the Characters tab off for one game, finishes their goal, and has them back unchanged', async () => {
  const journal = await open();
  const id = await addSampleGame(journal);
  const before = await journal.people.list(id);
  const goal = (await journal.entries.list(id)).find(({ personIds }) => personIds.length > 0)!;
  await journal.close();

  const choose = await renderRouter('./src/app', { initialUrl: `/game/${id}/tabs` });
  const row = { name: `Characters, ${before.length} saved` };
  await fireEvent.press(await screen.findByRole('checkbox', row));
  // Off, it waits among those that can be started again.
  expect(await screen.findByRole('button', { name: '+ Characters' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', row)).toBeNull();
  await act(async () => choose.unmount());

  const page = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByRole('button', { name: 'Choose tabs' });
  expect(screen.queryByRole('tab', { name: /^Characters/ })).toBeNull();
  await act(async () => page.unmount());

  const middle = await open();
  await middle.entries.setDone(goal.id, true);
  await middle.games.setTabs(id, null);
  await middle.close();

  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('tab', { name: `Characters, ${before.length}` }));
  expect(await screen.findByRole('button', { name: '+ Character or group' })).toBeTruthy();
  await screen.unmount();

  const after = await open();
  expect((await after.people.list(id)).map((person) => person.id)).toEqual(before.map((person) => person.id));
  expect((await after.entries.find(goal.id))?.personIds).toEqual(goal.personIds);
  await after.close();
});

it('hides a character from every page, shows them once, and deletes them for good', async () => {
  const journal = await open();
  const id = await addSampleGame(journal);
  const spider = (await journal.people.list(id)).find(({ name }) => name === 'Spider Faces')!;
  await journal.close();
  const person = `/game/${id}/person/${spider.id}`;

  let app = await renderRouter('./src/app', { initialUrl: person });
  await press('Hide spoilers');
  await type('Call it this instead', 'The one in the mask');
  await press('Hide');
  await waitFor(() => expect(app.getPathname()).toBe(person));
  expect(await screen.findByText('The one in the mask')).toBeTruthy();
  expect(screen.queryByText(/^Search the/)).toBeNull();
  await press('Show once');
  expect(await screen.findByText('Spider Faces')).toBeTruthy();
  await press('Hide again');
  await waitFor(() => expect(screen.queryByText('Spider Faces')).toBeNull());
  await act(async () => app.unmount());

  for (const page of [`/game/${id}`, `/game/${id}?tab=person`, `/game/${id}/recap`, person, '/']) {
    app = await renderRouter('./src/app', { initialUrl: page });
    await waitFor(() => expect(screen.queryAllByText(/Bring gold|in the mask|Lantern|Now/)).not.toEqual([]));
    // The to-do has the name in the player's own words, which stays theirs to hide.
    expect(screen.queryByText('Spider Faces')).toBeNull();
    expect(screen.queryByText(/· Spider Faces/)).toBeNull();
    await act(async () => app.unmount());
  }

  // Editing asks first, because a form shows everything.
  app = await renderRouter('./src/app', { initialUrl: `/game/${id}/person-form?person=${spider.id}` });
  expect(await screen.findByText('Show once')).toBeTruthy();
  expect(screen.queryByDisplayValue('Spider Faces')).toBeNull();
  await press('Show once');
  expect(await screen.findByDisplayValue('Spider Faces')).toBeTruthy();
  await act(async () => app.unmount());

  app = await renderRouter('./src/app', { initialUrl: person });
  await press('Delete character');
  await act(async () => app.unmount());
  app = await renderRouter('./src/app', { initialUrl: '/deleted' });
  await press('Delete The one in the mask forever');
  await press('Delete forever');
  expect(await screen.findByText('Nothing here.')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.people.reveal(id, spider.id)).toBeNull();
  await after.close();
});

it('changes the status and lists from the menu of a game in the Library, and can take it back', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const { id: next } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.saveQueue([id, next]);
  await journal.close();
  const saved = async () => {
    const reader = await open();
    const game = await reader.games.find(id);
    await reader.close();
    return game;
  };

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const hold = async () =>
    fireEvent((await screen.findAllByRole('button', { name: /^Tidewatch/ })).at(-1)!, 'accessibilityAction', {
      nativeEvent: { actionName: 'menu' },
    });
  await hold();
  await fireEvent.press(await screen.findByRole('radio', { name: 'On hold' }));
  expect(await screen.findByText('Tidewatch: On hold')).toBeTruthy();
  expect(await saved()).toMatchObject({ playState: 'onHold' });
  await press('Undo');
  expect(await screen.findByText("Haven't started")).toBeTruthy();
  expect(await saved()).toMatchObject({ playState: 'notStarted' });

  await hold();
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Up next' }));
  expect(await screen.findByText('Took Tidewatch out of Up next')).toBeTruthy();
  await press('Undo');
  await hold();
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Up next' })).toBeChecked());
  expect(await saved()).toMatchObject({ queuePosition: 1 });
  await act(async () => app.unmount());
});

it('shows where you left off on Home, and has steps and counting behind one button', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  await journal.sessions.add({
    id: 's',
    gameId: id,
    place: 'Pier',
    doing: null,
    nextStep: 'Ask the ferryman',
    accomplished: null,
    notes: null,
    playedAt: '2026-12-01T00:00:00.000Z',
    minutes: null,
  });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(
    await screen.findByLabelText('What you did: Pier. Where you were going: Ask the ferryman'),
  ).toBeTruthy();
  await press('Write a to-do for Tidewatch');
  expect(screen.queryByLabelText('Step 1')).toBeNull();
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Add steps' }));
  expect(await screen.findByLabelText('Step 1')).toBeTruthy();
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Count' }));
  expect(await screen.findByLabelText('So far')).toBeTruthy();
  await act(async () => app.unmount());
});

it('ends a session with or without a note, and still remembers the last note', async () => {
  const earlier = (minutes: number) => new Date(Date.now() - minutes * 60_000);
  const journal = await openJournal(openNodeDriver(path()), { ...fakeTools(), now: () => earlier(45) });
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const words = { doing: null, nextStep: null, accomplished: null, notes: null };
  await journal.sessions.add({
    ...words,
    id: 's',
    gameId: id,
    place: 'Pier',
    playedAt: '2026-12-01T00:00:00.000Z',
    minutes: 15,
  });
  await journal.playTime.start(id);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const back = () => waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await press(/End the session of Tidewatch/);
  expect(await screen.findByText('You played 45 min.')).toBeTruthy();
  await press('Cancel');
  await back();
  expect(await screen.findByText('Paused the session')).toBeTruthy();
  await press('Keep playing');
  expect(
    (await screen.findAllByRole('button', { name: /Pause the session of Tidewatch/ })).length,
  ).toBeGreaterThan(0);

  await press(/End the session of Tidewatch/);
  await press('No notes');
  await back();
  // Closed, the recap is the last note in one line. Open, it has every session.
  expect(await screen.findByText('Pier')).toBeTruthy();
  expect(screen.queryByText('Played a bit, nothing noteworthy.')).toBeNull();
  await press(/^Recap/);
  expect(await screen.findByText('Played a bit, nothing noteworthy.')).toBeTruthy();
  expect(await screen.findByText('Today · 45 min')).toBeTruthy();
  await act(async () => app.unmount());
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await screen.findByText('Played a bit, nothing noteworthy.')).toBeTruthy();
  await press('Full recap');
  expect(await screen.findByText('Your notes')).toBeTruthy();
  await screen.unmount();

  const after = await open();
  expect(await after.playTime.running()).toBeNull();
  expect((await after.sessions.list(id)).map(({ minutes }) => minutes)).toEqual([45, 15]);
  expect((await after.playTime.find(id)).otherMinutes).toBe(60);
  await after.close();
});

it('asks how long it was when a session ends hours after the timer started', async () => {
  const start = new Date(Date.now() - 9 * 3_600_000);
  const journal = await openJournal(openNodeDriver(path()), { ...fakeTools(), now: () => start });
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.playTime.start(id);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press(/End the session of Tidewatch/);
  await type('This session, hours', '1');
  await press('Save');
  expect(await screen.findByText('You played 1 h.')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.playTime.running()).toBeNull();
  await after.close();
});

it('opens a short page for session notes, and asks again for what was used last time', async () => {
  const earlier = (minutes: number) => new Date(Date.now() - minutes * 60_000);
  const journal = await openJournal(openNodeDriver(path()), { ...fakeTools(), now: () => earlier(45) });
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const other = await journal.games.add({ title: 'Glass Orchard' });
  await journal.playTime.start(id);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const back = () => waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await press(/End the session of Tidewatch/);
  expect(await screen.findByRole('button', { name: 'No notes' })).toBeTruthy();
  expect(screen.queryByLabelText('In this session')).toBeNull();
  await press('Keep playing');
  await back();

  await press(/End the session of Tidewatch/);
  await press('Session notes');
  expect(screen.queryByLabelText('Where are you?')).toBeNull();
  await fireEvent.changeText(await screen.findByLabelText('In this session'), 'Found a door');
  await press('Add place');
  await fireEvent.changeText(await screen.findByLabelText('Where are you?'), 'Pier');
  await press('Save');
  await back();
  await act(async () => app.unmount());

  const after = await open();
  const [session] = await after.sessions.list(id);
  expect(session).toMatchObject({ notes: 'Found a door', place: 'Pier', minutes: 45 });
  const saved = await after.settings.get('sessionQuestions');
  expect(toQuestions(saved, id)).toEqual(['place']);
  expect(toQuestions(saved, other.id)).toEqual([]);
  // Left empty the next time, it goes back under the buttons.
  expect(toQuestions(rememberQuestions(saved, id, { ...session, place: null }), id)).toEqual([]);
  expect(toQuestions('not json', id)).toEqual([]);
  await after.close();
});

it('moves a game that was on hold to Playing when a session starts, and back with Undo', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'onHold' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press(/Start a session of Tidewatch/);
  expect(await screen.findByText('Tidewatch: Playing')).toBeTruthy();
  expect(await screen.findByLabelText('Status, Playing')).toBeTruthy();
  await press('Undo');
  expect(await screen.findByLabelText('Status, On hold')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.playTime.running()).not.toBeNull();
  await after.close();
});
