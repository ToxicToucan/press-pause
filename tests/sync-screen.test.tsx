import { act, configure, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { readCode, toCode } from '@/domain/sync/code';
import { exchange } from '@/state/sync/exchange';
import { fromBase64Url, makeSeal } from '@/state/sync/seal';
import { createServer } from '@/state/sync/server';
import { startSync, syncNow } from '@/state/sync/sync';
import { openJournal, type Journal } from '@/storage/journal';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { invite, openSyncServer } from './sync-server';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => jest.requireActual('./webcrypto'));
jest.mock('@/config/app-info', () => {
  const { appInfo } = jest.requireActual('@/config/app-info');
  return { appInfo: { ...appInfo, syncUrl: 'https://sync.test' } };
});
const mockMake = jest.fn();
jest.mock('@/state/files/auto-copies', () => ({
  autoCopies: () => ({ make: mockMake, makeIfDue: async () => false, list: async () => [] }),
}));

const wait = { timeout: 8000 };
// Locking and unlocking takes longer than the usual second while many tests run at once.
configure({ asyncUtilTimeout: wait.timeout });
const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }, wait));

let server: ReturnType<typeof openSyncServer>;
const realFetch = globalThis.fetch;
let others: Journal[] = [];
let comeBack: () => Promise<void>;
beforeEach(() => {
  server = openSyncServer();
  globalThis.fetch = server.fetch;
  mockMake.mockReset();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const heard: ((state: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    heard.push(listener as (state: string) => void);
    return { remove: () => void heard.splice(heard.indexOf(listener as never), 1) } as never;
  });
  comeBack = () => act(async () => [...heard].forEach((listener) => listener('active')));
});
afterEach(async () => {
  globalThis.fetch = realFetch;
  for (const journal of others) await journal.close();
  others = [];
});

/** The PC, which has no screen here. */
async function openOther(code: Uint8Array, starts = false) {
  let count = 0;
  const journal = await openJournal(openNodeDriver(`${path()}-pc`), {
    now: () => new Date(),
    newId: () => `pc-${++count}`,
    digest,
  });
  others.push(journal);
  const remote = createServer('https://sync.test', await makeSeal(code), server.fetch);
  if (starts) await remote.start(invite);
  await journal.sync.connect('pc');
  return { journal, sync: () => exchange(journal.sync, remote) };
}
const here = async <T,>(work: (journal: Journal) => Promise<T>) => {
  const journal = await openJournal(openNodeDriver(path()), {
    now: () => new Date(),
    newId: () => 'one',
    digest,
  });
  try {
    return await work(journal);
  } finally {
    await journal.close();
  }
};
const secret = new Uint8Array(16).fill(5);

it('starts with the invite word, shows the code, and puts words from two devices in front of the player', async () => {
  const game = await here(async ({ games }) => {
    const { id } = await games.add({ title: 'Moonlit Keep' });
    await games.setNotes(id, 'Start');
    return id;
  });
  const app = await renderRouter('./src/app', { initialUrl: '/sync' });
  await fireEvent.changeText(await screen.findByLabelText('Invite word'), 'guess');
  await press('Start syncing');
  await screen.findByText("That isn't the invite word.");
  await fireEvent.changeText(screen.getByLabelText('Invite word'), invite);
  await press('Start syncing');
  await screen.findByText(/^Up to date, today at/, {}, wait);

  await press('Show the code');
  const code = (await screen.findByText(/^\w{4}(-\w{4}){6}$/)).props.children as string;
  const pc = await openOther(readCode(code));
  await pc.sync();
  expect((await pc.journal.games.list())[0].title).toBe('Moonlit Keep');

  // Offline on both sides, and both write on the same page.
  await pc.journal.games.setNotes(game, 'From the PC');
  server.isOnline = false;
  await press('Sync now');
  await screen.findByText(/can't be reached right now.*safe on this device/, {}, wait);
  await app.unmount();
  await here(({ games }) => games.setNotes(game, 'From the phone'));
  server.isOnline = true;
  await pc.sync();

  await renderRouter('./src/app', { initialUrl: '/sync' });
  await screen.findByText('Moonlit Keep. Game: Notes', {}, wait);
  await screen.findByText('From the PC');
  await screen.findByText('From the phone');
  await press('Keep both');
  await screen.findByText('Kept both');
  await waitFor(() => expect(screen.queryByText('Changed on two devices')).toBeNull());
  await comeBack();
  await waitFor(async () => {
    await pc.sync();
    expect(await pc.journal.games.findNotes(game)).toBe('From the PC\n\nFrom the phone');
  }, wait);

  await press('Delete the synced copy');
  await screen.findByText(/All your devices stop syncing/);
  const both = screen.getAllByRole('button', { name: 'Delete the synced copy' });
  await fireEvent.press(both.at(-1)!);
  await screen.findByText('Sync your devices', {}, wait);
  await expect(pc.sync()).rejects.toMatchObject({ problem: 'noAccess' });
}, 30_000);

it('sends what was written while the rest was on its way', async () => {
  let count = 0;
  const phone = await openJournal(openNodeDriver(path()), {
    now: () => new Date(),
    newId: () => `phone-${++count}`,
    digest,
  });
  others.push(phone);
  await startSync(phone, invite);
  await phone.games.add({ title: 'First' });
  // The first request asks for news, and the second one sends.
  server.before = async () => {
    server.before = async () => void (await phone.games.add({ title: 'Meanwhile' }));
  };
  await syncNow(phone);
  await syncNow(phone);
  const pc = await openOther(fromBase64Url((await phone.sync.link())!.secret));
  await pc.sync();
  expect((await pc.journal.games.list()).map(({ title }) => title).sort()).toEqual(['First', 'Meanwhile']);
});

it('asks what to do with the games that are here, and puts a copy aside first', async () => {
  await here(({ games }) => games.add({ title: 'Only here' }));
  const pc = await openOther(secret, true);
  await pc.journal.games.add({ title: 'From the PC' });
  await pc.journal.settings.set('profileName', 'Robin');
  await pc.sync();
  await renderRouter('./src/app', { initialUrl: '/sync' });
  const field = await screen.findByLabelText('Sync code');
  await fireEvent.changeText(field, 'ABCD');
  await press('Use this code');
  await screen.findByText(/^A sync code has 28 letters/);
  await fireEvent.changeText(field, toCode(new Uint8Array(16).fill(6)));
  await press('Use this code');
  await press('Only keep the synced one');
  await screen.findByText(/^No synced journal has this code/);
  await press('Cancel');
  await fireEvent.changeText(field, toCode(secret).toLowerCase());
  await press('Use this code');

  // Without a copy nothing goes.
  mockMake.mockRejectedValueOnce(new Error('Full'));
  await press('Only keep the synced one');
  await screen.findByText(/^That didn't work\. Your journal hasn't changed\./);
  await press('Only keep the synced one');
  await screen.findByText('Robin', {}, wait);
  expect(mockMake).toHaveBeenLastCalledWith('sync');
  await here(async ({ games }) =>
    expect((await games.list()).map(({ title }) => title)).toEqual(['From the PC']),
  );
}, 30_000);

it('joins without a question when there is nothing to lose, and asks after a restored backup', async () => {
  const pc = await openOther(secret, true);
  await pc.journal.games.add({ title: 'From the PC' });
  await pc.sync();
  const app = await renderRouter('./src/app', { initialUrl: '/sync' });
  await fireEvent.changeText(await screen.findByLabelText('Sync code'), toCode(secret));
  await press('Use this code');
  await screen.findByText(/^Up to date/, {}, wait);
  await app.unmount();

  await here(async ({ games, backup }) => {
    const file = await backup.create();
    await games.add({ title: 'Too much' });
    await backup.restore(file);
    await games.add({ title: 'Since then' });
  });
  await renderRouter('./src/app', { initialUrl: '/sync' });
  await screen.findByText('Which journal counts?', {}, wait);
  await pc.sync();
  expect(await pc.journal.games.list()).toHaveLength(1);
  await press('Use this one everywhere');
  await screen.findByText(/^Up to date/, {}, wait);
  await pc.sync();
  expect((await pc.journal.games.list()).map(({ title }) => title).sort()).toEqual([
    'From the PC',
    'Since then',
  ]);
}, 30_000);
