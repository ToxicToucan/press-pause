import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { blankEntry } from '@/domain/journal/entry';
import { sayVault } from '@/domain/files/vault-words';
import { shareAsZip } from '@/state/files/obsidian-files';
import { vaultFolder } from '@/state/files/vault-folder';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { makeVault } from './made-up-vault';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: {},
  digestStringAsync: async (_: unknown, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));
jest.mock('@/state/files/obsidian-files', () => ({ shareAsZip: jest.fn() }));
jest.mock('@/state/files/vault-folder', () => ({ vaultFolder: {} }));

const { vault, disk } = makeVault(() => {
  throw new Error('The app has the journal.');
});
/** Stands for iOS: the picker, and the bookmark that brings the folder back. */
const phone = { answer: 'picked', isKept: false, isThere: true };
beforeEach(() => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  vault.files.clear();
  Object.assign(phone, { answer: 'picked', isKept: false, isThere: true });
  Object.assign(vaultFolder!, disk, {
    pick: jest.fn(async () => {
      phone.isKept ||= phone.answer === 'picked';
      return phone.answer;
    }),
    open: async () => (phone.isKept ? { isOpen: phone.isThere, name: 'My vault', isVault: true } : null),
    forget: async () => void (phone.isKept = false),
    holdOn: async () => undefined,
    isDone: async () => undefined,
  });
});

const press = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('button', { name }));
const turn = async () =>
  await fireEvent.press(await screen.findByRole('switch', { name: 'Keep notes in Obsidian' }));
const wait = { timeout: 8000 };
let comeBack: () => Promise<void>;
beforeEach(() => {
  const heard: ((state: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    heard.push(listener as (state: string) => void);
    return { remove: () => void heard.splice(heard.indexOf(listener as never), 1) } as never;
  });
  comeBack = () => act(async () => [...heard].forEach((listener) => listener('active')));
});

it('keeps the notes in the vault while the switch is on', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/obsidian' });
  phone.answer = 'blocked';
  await turn();
  expect(
    await screen.findByText(/^iOS didn’t let the app have the folder, so nothing was changed\./),
  ).toBeTruthy();
  phone.answer = 'cancelled';
  await turn();
  expect(await screen.findByText(/^No folder came, so nothing was changed\./)).toBeTruthy();
  expect(vault.files.size).toBe(0);

  phone.answer = 'picked';
  await turn();
  expect(await screen.findByText(/^Your notes are in "My vault"\. Up to date at/, {}, wait)).toBeTruthy();
  expect(vault.names()).toContain('Game Journal.md');

  vault.put('Lamp.md', 'Under the stairs');
  await comeBack();
  expect(await screen.findByText(/1 page came in from Obsidian\./, {}, wait)).toBeTruthy();
  expect(vault.files.get('Lamp.md')!.text).toContain('journal-id');

  phone.isThere = false;
  await press('Check now');
  expect(await screen.findByText(/^The folder can't be opened right now\./, {}, wait)).toBeTruthy();
  phone.isThere = true;
  await press('Pick your vault again');
  expect(await screen.findByText(/^Your notes are in "My vault"/, {}, wait)).toBeTruthy();

  vault.files.clear();
  await press('Check now');
  expect(await screen.findByText(/^The notes aren't in "My vault" any more\./, {}, wait)).toBeTruthy();
  expect(vault.files.size).toBe(0);
  await press('Write them again');
  await waitFor(() => expect(vault.files.get('Lamp.md')!.text).toContain('Under the stairs'), wait);

  await turn();
  expect(await screen.findByText(/^Off\. All your notes are in the app/, {}, wait)).toBeTruthy();
  expect(vault.files.size).toBeGreaterThan(1);
  expect(phone.isKept).toBe(false);
  await app.unmount();
}, 40_000);

it('shows what came from Obsidian on the page that is open, and types on from there', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const text = 'Lamp\n\nUnder the stairs';
  const { id } = await journal.entries.add({ ...blankEntry, kind: 'note', gameId, text });
  await journal.settings.set('notepadPage', `${gameId} entry/${id}`);
  await journal.settings.set('keepsInVault', 'on');
  await journal.close();
  phone.isKept = true;
  const app = await renderRouter('./src/app', { initialUrl: '/notepad' });
  const box = () => screen.findByPlaceholderText('Write anything.');
  await press('Write more');
  await fireEvent.changeText(await box(), 'Lamp\n\nUnder the old stairs');
  // While someone types, nothing comes in.
  await comeBack();
  await act(async () => void jest.advanceTimersByTime(3000));
  await comeBack();
  await waitFor(() => expect(vault.read('Lamp')).toContain('old stairs'), wait);

  vault.change('Lamp', 'Under', 'It is under');
  await comeBack();
  // The box with the older words is gone, so none of them can be typed over the new ones.
  await screen.findByText(/It is under the old stairs/, {}, wait);
  await press('Write more');
  expect((await box()).props.value).toBe('Lamp\n\nIt is under the old stairs');
  await fireEvent.changeText(await box(), 'Lamp\n\nIt is under the old stairs.');
  await act(async () => void jest.advanceTimersByTime(3000));
  await comeBack();
  await waitFor(() => expect(vault.read('Lamp')).toContain('It is under the old stairs.'), wait);
  expect(vault.names().filter((name) => name.includes('from Obsidian'))).toEqual([]);
  await app.unmount();
}, 40_000);

it('makes a ZIP', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/more' });
  await press(/^Other apps/);
  await press(/^Obsidian/);
  jest.mocked(shareAsZip).mockRejectedValueOnce(new Error('No room'));
  await press('Make a ZIP');
  expect(await screen.findByText(/^That didn't finish\. Your journal is fine\./)).toBeTruthy();
  await app.unmount();
});

it('says what needs the player', () => {
  const news = { received: 0, welcomed: 0, doubled: 0, held: [], refused: [], waiting: 0 };
  const say = (more: object) =>
    sayVault({ is: 'on', vault: 'V', isVault: true, at: new Date(), news: { ...news, ...more } }).text;
  expect(say({})).toMatch(/^Your notes are in "V"\. Up to date at [^.]+\.$/);
  expect(say({ held: ['Door'] })).toMatch(/"Door" changed in Obsidian and waits/);
  expect(say({ refused: ['a', 'b', 'c', 'd', 'e'] })).toMatch(/can't read "a", "b", "c" and 2 more/);
  expect(say({ waiting: 2, doubled: 1 })).toMatch(/1 page changed in both places.*bringing 2 files/);
});
