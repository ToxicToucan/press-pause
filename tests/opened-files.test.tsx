import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import appJson from '../app.json';
import { redirectSystemPath } from '@/app/+native-intent';
import { pageForFile } from '@/state/files/opened-files';
import { openJournal } from '@/storage/journal';
import { createSpreadsheet } from '@/storage/spreadsheet';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
  openFile: async (name: string, folder: string) =>
    jest.requireActual('./node-driver').openNodeDriver(`${folder}/${name}`),
}));
const mockShare = jest.fn(async (_address: string) => undefined);
jest.mock('expo-sharing', () => ({ shareAsync: (address: string) => mockShare(address) }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));
jest.mock('expo-file-system', () => ({
  FileMode: { ReadOnly: 'r' },
  Paths: {
    document: {
      toString: () => 'documents',
      list: () =>
        jest
          .requireActual('node:fs')
          .readdirSync(jest.requireActual('node:os').tmpdir())
          .filter((name: string) => name.startsWith('documents-'))
          .map((name: string) => ({ name: name.slice('documents-'.length) })),
    },
    cache: 'cache',
  },
  File: class {
    path: string;
    get name() {
      return this.path
        .split('/')
        .at(-1)!
        .replace(/^documents-/, '');
    }
    constructor(...parts: string[]) {
      const name = parts.join('-');
      if (name.startsWith('file://')) {
        this.path = decodeURI(name.slice(7));
        return;
      }
      this.path = jest.requireActual('node:path').join(jest.requireActual('node:os').tmpdir(), name);
    }
    get exists() {
      return jest.requireActual('node:fs').existsSync(this.path);
    }
    text = async () => jest.requireActual('node:fs').readFileSync(this.path, 'utf8');
    get uri() {
      return `file://${this.path}`;
    }
    open = () => ({
      readBytes: async (count: number) =>
        new Uint8Array(jest.requireActual('node:fs').readFileSync(this.path).subarray(0, count)),
      close: () => undefined,
    });
    copy = async (to: { path: string }) => jest.requireActual('node:fs').copyFileSync(this.path, to.path);
    bytes = async () => new Uint8Array(jest.requireActual('node:fs').readFileSync(this.path));
    digest = async () =>
      jest
        .requireActual('node:crypto')
        .createHash('sha256')
        .update(jest.requireActual('node:fs').readFileSync(this.path))
        .digest('hex');
    delete = () => jest.requireActual('node:fs').rmSync(this.path);
    create = () => undefined;
    write = (text: string) => jest.requireActual('node:fs').writeFileSync(this.path, text);
    move = (to: { path: string }) => jest.requireActual('node:fs').renameSync(this.path, to.path);
  },
}));

const inbox = (name: string) => join(tmpdir(), `documents-Inbox-${name}`);
const here = 'file:///private/var/mobile/Containers/Data/Application/1-2/Documents/Inbox/';

it('finds the page for a file, and leaves every other address alone', () => {
  expect(pageForFile(`${here}journal-backup%202.json`)).toBe('/backup?opened=journal-backup%202.json');
  expect(pageForFile(`${here}Ann%20&%20Bo+1.json`)).toBe('/backup?opened=Ann%20%26%20Bo%2B1.json');
  expect(pageForFile(`${here}Games.XLSX`)).toBe('/spreadsheet?opened=Games.XLSX');
  expect(pageForFile(`${here}list.csv`)).toBe('/spreadsheet?opened=list.csv');
  // Not a copy, but the file itself.
  expect(pageForFile('file:///private/var/Caches/my%20backup.json')).toBe(
    '/backup?opened=file%3A%2F%2F%2Fprivate%2Fvar%2FCaches%2Fmy%2520backup.json',
  );
  expect(pageForFile('https://example.com/backup.json')).toBeNull();
  expect(pageForFile('gamejournal://memo?kind=mystery')).toBeNull();
  const types = appJson.expo.ios.infoPlist.CFBundleDocumentTypes.flatMap((type) => type.LSItemContentTypes);
  expect(types).toEqual([
    'public.json',
    'com.toxictoucan.gamejournal.backup',
    'org.openxmlformats.spreadsheetml.sheet',
    'public.comma-separated-values-text',
    'com.adobe.pdf',
  ]);
});

it('restores a backup from a file, from start to finish', async () => {
  const old = await openJournal(openNodeDriver(otherPath()), fakeTools());
  const { id } = await old.games.add({ title: 'Glass Orchard' });
  await old.playTime.start(id);
  writeFileSync(inbox('Ann & Bo+1.json'), await old.backup.create());
  await old.close();
  const now = await openJournal(openNodeDriver(path()), fakeTools('new'));
  const { id: tidewatch } = await now.games.add({ title: 'Tidewatch' });
  await now.close();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));

  // The player was on a page of a game that the backup doesn't have.
  await renderRouter('./src/app', { initialUrl: `/game/${tidewatch}/recap` });
  await screen.findAllByText('Tidewatch');
  await act(async () => router.push(pageForFile(`${here}Ann%20&%20Bo+1.json`) as '/backup'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Replace my journal' }));
  expect(await screen.findByText('Done. Your journal is now the one from the backup.')).toBeTruthy();
  await act(async () => router.back());
  await fireEvent.press(await screen.findByRole('button', { name: 'Go to Home' }));
  expect((await screen.findAllByText('Glass Orchard')).length).toBeGreaterThan(0);
  expect(screen.queryByText('Tidewatch')).toBeNull();
  rmSync(join(tmpdir(), 'documents-before-restore.json'));
  await screen.unmount();
});

it('restores a journal with more pictures than fit in one text, and takes it back', async () => {
  const old = await openJournal(openNodeDriver(otherPath()), fakeTools());
  const { id } = await old.games.add({ title: 'Glass Orchard' });
  await old.games.setPhoto(id, 'cover', { data: 'QUJD', width: 3, height: 4 });
  const large = inbox('large.journalbackup');
  rmSync(large, { force: true });
  await old.backup.createLarge({ open: async () => openNodeDriver(large) });
  await old.close();
  const now = await openJournal(openNodeDriver(path()), fakeTools('new'));
  const { id: tidewatch } = await now.games.add({ title: 'Tidewatch' });
  await now.games.setPhoto(tidewatch, 'cover', { data: 'QUJD', width: 3, height: 4 });
  await now.close();
  // Made in the database, so the test itself never holds it.
  const driver = openNodeDriver(path());
  await driver.run("UPDATE pictures SET data = printf('%.*c', 251000000, 'A')", []);
  await driver.close();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));

  // Saving it makes a large file too, without anyone having to choose.
  await renderRouter('./src/app', { initialUrl: '/backup' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Save backup file' }));
  await waitFor(() => expect(mockShare).toHaveBeenCalled(), { timeout: 20_000 });
  const [address] = mockShare.mock.lastCall!;
  expect(address).toMatch(/journal-backup-[\d-]+\.journalbackup$/);
  await screen.findByText('Today');
  const saved = openNodeDriver(address.slice('file://'.length));
  expect(await saved.all('SELECT length(data) AS size FROM pictures', [])).toEqual([{ size: 251_000_000 }]);
  await saved.close();
  await screen.unmount();
  rmSync(address.slice('file://'.length));

  await renderRouter('./src/app', { initialUrl: '/backup?opened=large.journalbackup' });
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Replace my journal' }, { timeout: 20_000 }),
  );
  await screen.findByText('Done. Your journal is now the one from the backup.', {}, { timeout: 20_000 });
  expect(existsSync(large)).toBe(false);
  expect(existsSync(join(tmpdir(), 'cache-opened.journalbackup'))).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(screen.queryByText(/^Done. Your journal/)).toBeNull(), { timeout: 20_000 });
  await screen.unmount();
  const after = await openJournal(openNodeDriver(path()), fakeTools('after'));
  expect((await after.games.list()).map(({ title }) => title)).toEqual(['Tidewatch']);
  expect(await after.backup.isLarge()).toBe(true);
  await after.close();
  rmSync(join(tmpdir(), 'documents-before-restore.json'));
}, 60_000);

it('says what a restore shows and leaves behind, and Undo brings back what was half written', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const { id: note } = await journal.entries.add({ gameId: id, kind: 'note', text: 'The keeper did it' });
  writeFileSync(inbox('before.json'), await journal.backup.create());
  await journal.hidden.set(id, 'entry', note, { parts: ['text'], label: null });
  await journal.close();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));

  await renderRouter('./src/app', { initialUrl: '/inbox' });
  await fireEvent.changeText(await screen.findByLabelText('Note'), 'Ask about the lam');
  await act(async () => router.push('/backup?opened=before.json'));
  expect(
    await screen.findByText('Hidden now but not in the backup, so spoilers show again: 1 thing.'),
  ).toBeTruthy();
  expect(screen.getByText(/something half written/)).toBeTruthy();
  expect(screen.queryByText('It matches your journal.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Replace my journal' }));
  await screen.findByText('Done. Your journal is now the one from the backup.');
  // The words went with the journal they were for, also on the page that was still open.
  await act(async () => router.back());
  expect((await screen.findByLabelText('Note')).props.value).toBe('');
  await fireEvent.press(await screen.findByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(screen.getByLabelText('Note').props.value).toBe('Ask about the lam'));
  await screen.unmount();

  const after = await openJournal(openNodeDriver(path()), fakeTools('after'));
  expect((await after.entries.find(note))!.text).toBe('Hidden note');
  await after.close();
  expect(readdirSync(tmpdir()).filter((name) => name.startsWith('documents-before-restore'))).toEqual([
    'documents-before-restore.json',
  ]);
  rmSync(join(tmpdir(), 'documents-before-restore.json'));
});

it('shows a backup and an Excel file that were opened with the app, before anything changes', async () => {
  const old = await openJournal(openNodeDriver(otherPath()), fakeTools());
  await old.games.add({ title: 'Glass Orchard' });
  writeFileSync(inbox('my backup.json'), await old.backup.create());
  writeFileSync(inbox('games.xlsx'), await createSpreadsheet(old));
  await old.close();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));

  await renderRouter('./src/app', { initialUrl: '/backup?opened=my%20backup.json' });
  expect(await screen.findByText('Comes back: 1 game.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Restore this backup' })).toBeTruthy();
  expect(existsSync(inbox('my backup.json'))).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByText(/tap Share and pick/)).toBeTruthy();
  await screen.unmount();

  await renderRouter('./src/app', { initialUrl: '/spreadsheet?opened=games.xlsx' });
  expect(await screen.findByRole('button', { name: 'Bring these games in' })).toBeTruthy();
  expect(screen.getByText('Glass Orchard')).toBeTruthy();
  await screen.unmount();

  // The file itself is read and stays where it is.
  const outside = join(tmpdir(), 'my own backup.json');
  const other = await openJournal(openNodeDriver(otherPath()), fakeTools('other'));
  writeFileSync(outside, await other.backup.create());
  await other.close();
  const itself = pageForFile(`file://${outside.replaceAll(' ', '%20')}`);
  await renderRouter('./src/app', { initialUrl: itself ?? '' });
  expect(await screen.findByRole('button', { name: 'Restore this backup' })).toBeTruthy();
  expect(existsSync(outside)).toBe(true);
  rmSync(outside);
  await screen.unmount();

  // A link from somewhere else can't reach a file outside that folder.
  writeFileSync(inbox('x'), 'mine');
  await renderRouter('./src/app', { initialUrl: '/backup?opened=..%2Fx' });
  expect(await screen.findByText("That file couldn't be opened. Your journal hasn't changed.")).toBeTruthy();
  expect(readFileSync(inbox('x'), 'utf8')).toBe('mine');
  rmSync(inbox('x'));
  await screen.unmount();
});

it('says so when a backup is left before it was restored, and leads back to it', async () => {
  const old = await openJournal(openNodeDriver(otherPath()), fakeTools());
  await old.games.add({ title: 'Glass Orchard' });
  writeFileSync(inbox('mine.json'), await old.backup.create());
  await old.close();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Add a game' });
  await act(async () => router.push('/backup?opened=mine.json'));
  await screen.findByText('Nothing is restored yet. Tap the button to do it.');
  // Nothing can go in an empty journal, so there is nothing to warn about.
  expect(screen.queryByText(/stays on this phone as a copy/)).toBeNull();
  await act(async () => router.back());
  await screen.findByText('The backup isn’t restored yet');
  await fireEvent.press(screen.getByRole('button', { name: 'Go back to it' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Restore this backup' }));
  await screen.findByText('Done. Your journal is now the one from the backup.');
  await fireEvent.press(screen.getByRole('button', { name: 'Go to Home' }));
  await waitFor(() => expect(app.getPathname()).toBe('/'));
  expect((await screen.findAllByText('Glass Orchard')).length).toBeGreaterThan(0);
  expect(screen.queryByText('The backup isn’t restored yet')).toBeNull();
  rmSync(join(tmpdir(), 'documents-before-restore.json'));
  await screen.unmount();
});

it('leads home from a link to nowhere', async () => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  await renderRouter('./src/app', { initialUrl: '/no/such/page' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Go to Home' }));
  expect(await screen.findByRole('button', { name: 'Add a game' })).toBeTruthy();
  await screen.unmount();
});

test('a link to the old Library page opens Home, and other links stay as they are', () => {
  expect(redirectSystemPath({ path: 'gamejournal://library', initial: false })).toBe('/');
  expect(redirectSystemPath({ path: '/library?show=playing', initial: false })).toBe('/?show=playing');
  expect(redirectSystemPath({ path: 'gamejournal://memo?kind=mystery', initial: false })).toBe(
    'gamejournal://memo?kind=mystery',
  );
});
