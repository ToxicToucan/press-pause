import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import appJson from '../app.json';
import { redirectSystemPath } from '@/app/+native-intent';
import { pageForFile } from '@/state/opened-files';
import { openJournal } from '@/storage/journal';
import { createSpreadsheet } from '@/storage/spreadsheet';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'documents', cache: 'cache' },
  File: class {
    path: string;
    constructor(...parts: string[]) {
      const name = parts.join('-');
      this.path = jest.requireActual('node:path').join(jest.requireActual('node:os').tmpdir(), name);
    }
    get exists() {
      return jest.requireActual('node:fs').existsSync(this.path);
    }
    text = async () => jest.requireActual('node:fs').readFileSync(this.path, 'utf8');
    bytes = async () => new Uint8Array(jest.requireActual('node:fs').readFileSync(this.path));
    delete = () => jest.requireActual('node:fs').rmSync(this.path);
  },
}));

const inbox = (name: string) => join(tmpdir(), `documents-Inbox-${name}`);
const here = 'file:///private/var/mobile/Containers/Data/Application/1-2/Documents/Inbox/';

it('finds the page for a file, and leaves every other address alone', () => {
  expect(pageForFile(`${here}journal-backup%202.json`)).toBe('/backup?opened=journal-backup%202.json');
  expect(pageForFile(`${here}Games.XLSX`)).toBe('/spreadsheet?opened=Games.XLSX');
  expect(pageForFile(`${here}list.csv`)).toBe('/spreadsheet?opened=list.csv');
  expect(pageForFile('file:///private/var/mobile/Documents/SQLite/journal.db')).toBeNull();
  expect(pageForFile('gamejournal://memo?kind=mystery')).toBeNull();
  const types = appJson.expo.ios.infoPlist.CFBundleDocumentTypes.flatMap((type) => type.LSItemContentTypes);
  expect(types).toEqual([
    'public.json',
    'org.openxmlformats.spreadsheetml.sheet',
    'public.comma-separated-values-text',
  ]);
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
  expect(screen.getByRole('button', { name: 'Replace my journal' })).toBeTruthy();
  expect(existsSync(inbox('my backup.json'))).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByText(/tap Share and pick/)).toBeTruthy();
  await screen.unmount();

  await renderRouter('./src/app', { initialUrl: '/spreadsheet?opened=games.xlsx' });
  expect(await screen.findByRole('button', { name: 'Bring these games in' })).toBeTruthy();
  expect(screen.getByText('Glass Orchard')).toBeTruthy();
  await screen.unmount();

  // A link from somewhere else can't reach a file outside that folder.
  writeFileSync(inbox('x'), 'mine');
  await renderRouter('./src/app', { initialUrl: '/backup?opened=..%2Fx' });
  expect(await screen.findByText("That file couldn't be opened. Your journal hasn't changed.")).toBeTruthy();
  expect(readFileSync(inbox('x'), 'utf8')).toBe('mine');
  rmSync(inbox('x'));
  await screen.unmount();
});

test('a link to the old Library page opens Home, and other links stay as they are', () => {
  expect(redirectSystemPath({ path: 'gamejournal://library' })).toBe('/');
  expect(redirectSystemPath({ path: '/library?show=playing' })).toBe('/?show=playing');
  expect(redirectSystemPath({ path: 'gamejournal://memo?kind=mystery' })).toBe(
    'gamejournal://memo?kind=mystery',
  );
});
