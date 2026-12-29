import { setTimeout as wait } from 'node:timers/promises';

import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { toMarkdownFile, type SharedDocument } from '@/domain/writing/document';
import { partTitles } from '@/domain/writing/script';
import { shareDocument } from '@/state/files/share-document';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('@/state/files/share-document', () => ({ shareDocument: jest.fn(async () => undefined) }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const tick = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('checkbox', { name }));
const settled = () => act(() => wait(50));

async function start(fill: (journal: Journal, id: string) => Promise<unknown>, url: (id: string) => string) {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await fill(journal, id);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: url(id) });
  return { id, app, at: (page: string) => waitFor(() => expect(app.getPathname()).toBe(page)) };
}

async function kept(id: string) {
  await settled();
  const journal = await openJournal(openNodeDriver(path()), fakeTools('later'));
  const found = await journal.scripts.find(id);
  await journal.close();
  return found;
}
const titles = async (id: string) => (await kept(id)).script?.parts.map(({ title }) => title);
const scriptsOn = (journal: Journal) => journal.settings.set('scripts', 'on');

it('has no Script tab and nothing about scripts until they are turned on', async () => {
  const { id } = await start(
    (journal, gameId) => journal.entries.add({ gameId, kind: 'note', text: 'The bell' }),
    (game) => `/game/${game}`,
  );
  await press('More actions for The bell');
  await screen.findByRole('button', { name: 'Pin to top' });
  await settled();
  expect(screen.queryByText('Use in script')).toBeNull();
  expect(screen.queryByRole('tab', { name: /^Script/ })).toBeNull();
  await screen.unmount();

  const app = await renderRouter('./src/app', { initialUrl: '/scripts' });
  await fireEvent.press(await screen.findByRole('switch', { name: 'Write scripts' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Fast' }));
  await fireEvent.press(await screen.findByRole('radio', { name: '8 minutes' }));
  expect(await screen.findByText(/^175 words a minute/)).toBeTruthy();
  await settled();
  await app.unmount();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await screen.findByRole('tab', { name: /^Script/ })).toBeTruthy();
});

it('saves a note, starts a script, writes a part with it, and shares it all', async () => {
  const { id, at } = await start(
    async (journal, gameId) => {
      await scriptsOn(journal);
      await journal.entries.add({ gameId, kind: 'note', text: 'The bell rings twice' });
      await journal.entries.add({ gameId, kind: 'note', text: 'Another thing' });
    },
    (game) => `/game/${game}`,
  );
  await press('More actions for The bell rings twice');
  await press('Use in script');
  expect((await kept(id)).notes).toHaveLength(1);
  await fireEvent.press(await screen.findByRole('tab', { name: /^Script/ }));
  await press(/^Review, Hook/);
  expect(await titles(id)).toHaveLength(5);

  await press(/^Hook, Empty/);
  await at('/notepad');
  expect(await screen.findByText('Empty')).toBeTruthy();
  await press('Write');
  const box = (await screen.findAllByLabelText('Hook')).at(-1)!;
  await fireEvent.changeText(box, 'One two **three** four five');
  await fireEvent(box, 'blur');
  expect(await screen.findByText('0:02 to say')).toBeTruthy();

  await press('+ From your journal');
  await at(`/game/${id}/script-add`);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Notes' }));
  await tick(/^The bell rings twice/);
  await press('Add 1');
  await at('/notepad');
  await tick('Used: The bell rings twice');
  expect(await screen.findByText('1 of 1 used')).toBeTruthy();
  expect(await kept(id)).toMatchObject({
    script: { parts: [{ text: 'One two **three** four five' }, {}, {}, {}, {}] },
    notes: [{ isUsed: true, title: 'The bell rings twice' }],
  });

  await press('App mode');
  await at(`/game/${id}`);
  await press('Share');
  await at(`/game/${id}/script-share`);
  await press('Share');
  await press('Markdown (MD)');
  await waitFor(() => expect(shareDocument).toHaveBeenCalled());
  const [file, kind] = jest.mocked(shareDocument).mock.calls[0];
  expect(kind).toBe('md');
  expect(toMarkdownFile(file as SharedDocument)).toContain('- [x] The bell rings twice (Note)');
});

it('names, moves and removes parts, each with a way back', async () => {
  const { id, at } = await start(
    async (journal, gameId) => {
      await scriptsOn(journal);
      await journal.scripts.start(gameId, 'blank');
    },
    (game) => `/game/${game}?tab=script`,
  );
  await press('+ Part');
  await at(`/game/${id}/script-part`);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Ending' }));
  await press('Save');
  await at(`/game/${id}`);
  expect(await titles(id)).toEqual(['Part 1', 'Ending']);
  await press('More actions for Ending');
  await press('Move up');
  expect(await titles(id)).toEqual(['Ending', 'Part 1']);
  await press(/^Undo/);
  expect(await titles(id)).toEqual(['Part 1', 'Ending']);
  await press('More actions for Part 1');
  await press('Remove');
  expect(await titles(id)).toEqual(['Ending']);
  await press(/^Undo/);
  expect(await titles(id)).toEqual(['Part 1', 'Ending']);
  await press('Delete script');
  expect(await screen.findByText('Start a script')).toBeTruthy();
  await press(/^Undo/);
  expect(await titles(id)).toEqual(['Part 1', 'Ending']);
});

it('reads the whole script aloud on its own page, and has it as a folder in Notepad mode', async () => {
  const { id } = await start(
    async (journal, gameId) => {
      await scriptsOn(journal);
      await journal.scripts.start(gameId, 'review');
      const { script } = await journal.scripts.find(gameId);
      await journal.pages.write({ kind: 'script', id: script!.parts[1].id }, 'A lighthouse keeper.');
    },
    (game) => `/game/${game}/read?about=script`,
  );
  expect(await screen.findByText('Story')).toBeTruthy();
  expect(await screen.findByText(/A lighthouse keeper/)).toBeTruthy();
  expect(screen.queryByText('Hook')).toBeNull();
  await screen.unmount();
  await renderRouter('./src/app', { initialUrl: `/notepad?game=${id}&tab=script` });
  expect(await screen.findByRole('button', { name: 'Verdict' })).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Add Part, in Script' })).toBeTruthy();
});

it('starts from one of the outlines behind More outlines, or as talking points without a time', async () => {
  const { id } = await start(scriptsOn, (game) => `/game/${game}?tab=script`);
  await screen.findByRole('button', { name: /^Talking points/ });
  expect(screen.queryByRole('button', { name: /^Top five/ })).toBeNull();
  await press('More outlines');
  expect(screen.queryByRole('button', { name: 'More outlines' })).toBeNull();
  await screen.findByRole('button', { name: /^Top five/ });
  await press(/^Talking points/);
  expect(await screen.findByText('0 points')).toBeTruthy();
  expect(await titles(id)).toEqual(partTitles('points'));
});

it('adds a second script, goes between them, and shows nothing about that while there is one', async () => {
  const { id, at } = await start(
    async (journal, gameId) => {
      await scriptsOn(journal);
      await journal.scripts.start(gameId, 'review');
    },
    (game) => `/game/${game}?tab=script`,
  );
  await screen.findByRole('button', { name: 'New script' });
  expect(screen.queryByRole('radio', { name: 'Review' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Rename script' })).toBeNull();
  await press('New script');
  await at(`/game/${id}/script-new`);
  await press(/^Talking points/);
  await at(`/game/${id}`);
  await screen.findByRole('radio', { name: 'Talking points', checked: true });
  expect(await titles(id)).toEqual(partTitles('points'));

  await press('Rename script');
  await fireEvent.changeText(await screen.findByLabelText('What is this script called?'), 'The lamps');
  await press('Save');
  await at(`/game/${id}`);
  await screen.findByRole('radio', { name: 'The lamps' });
  await fireEvent.press(await screen.findByRole('radio', { name: 'Review' }));
  await screen.findByRole('button', { name: /^Verdict/ });
  expect(await titles(id)).toEqual(partTitles('review'));
  await press('Delete script');
  await screen.findByText(/^Deleted Review/);
  expect((await kept(id)).script?.name).toBe('The lamps');
  await press('Undo');
  await screen.findByRole('radio', { name: 'Review', checked: true });
});
