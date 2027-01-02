import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { folderCopiesToDrop, nameOfFolderCopy } from '@/domain/files/folder-copies';
import { createCopyKeeper } from '@/storage/copies';
import { openJournal, type Journal } from '@/storage/journal';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

/** The folder in Files, and what it does when a test wants trouble. */
const mockFolder = {
  files: new Map<string, number>(),
  is: 'none' as 'none' | 'open' | 'lost',
  cuts: false,
};
const mockMark = { now: null as { copyId: number; at: string } | null };
const mockKeeper = jest.fn();
jest.mock('@/state/files/backup-folder', () => ({
  backupFolder: {
    pick: async () => {
      mockFolder.is = 'open';
      return 'picked';
    },
    look: async () => (mockFolder.is === 'none' ? null : { isOpen: mockFolder.is === 'open', name: 'Saves' }),
    forget: async () => {
      mockFolder.is = 'none';
    },
    list: async () => [...mockFolder.files].map(([name, size]) => ({ name, size })),
    put: async (file: string, name: string) => {
      const size = mockFolder.cuts ? 1 : Number(file);
      mockFolder.files.set(name, size);
      return size;
    },
    remove: async (name: string) => void mockFolder.files.delete(name),
  },
  readMark: async () => mockMark.now,
  writeMark: async (next: typeof mockMark.now) => {
    mockMark.now = next;
  },
}));
jest.mock('@/state/files/auto-copies', () => ({ autoCopies: () => mockKeeper() }));
jest.mock('@/state/files/pdfs-in-backup', () => ({ pdfsInBackup: null }));
// The address of the made-up file is its size, which is all this test wants to know of it.
jest.mock('@/state/files/backup-files', () => ({
  makeBackupFile: async (backup: { create: () => Promise<string> }) => {
    const size = (await backup.create()).length;
    return { uri: String(size), size, ending: 'json', drop: () => undefined };
  },
}));

// Read after the mocks.
const load = () =>
  jest.requireActual<typeof import('@/state/files/folder-backup')>('@/state/files/folder-backup');

const path = useTemporaryJournalPath();
let time = new Date(2027, 0, 2, 13, 5);
let journal: Journal;

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout'], now: time });
  mockFolder.files.clear();
  mockFolder.is = 'none';
  mockFolder.cuts = false;
  mockMark.now = null;
  const folder = dirname(path());
  mockKeeper.mockReturnValue(
    createCopyKeeper(
      {
        journal: path(),
        path: (name) => join(folder, name),
        open: async (name) => openNodeDriver(join(folder, name)),
        remove: (name) => rmSync(join(folder, name), { force: true }),
      },
      { now: () => new Date(), digest },
    ),
  );
  journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.games.add({ title: 'Tidewatch' });
});
afterEach(async () => {
  await journal.close();
  jest.useRealTimers();
});

/** Some days later, at the same hour. */
const later = (days: number) => {
  time = new Date(2027, 0, 2 + days, 13, 5);
  jest.setSystemTime(time);
};
const names = () => [...mockFolder.files.keys()].sort();

it('names its copies by day and hour, and only ever lets go of its own', () => {
  const name = nameOfFolderCopy('Press Pause', new Date(2027, 0, 2, 13, 5), 'json');
  expect(name).toBe('Press Pause auto 2027-01-02 1305.json');
  const own = [1, 2, 3, 4].map((day) =>
    nameOfFolderCopy('Press Pause', new Date(2027, 0, day, 9, 0), 'json'),
  );
  const others = [
    'Press Pause backup 2026-01-01.json',
    'Alter Vox auto 2026-01-01 0900.json',
    'Press Pause auto notes.json',
  ];
  expect(folderCopiesToDrop('Press Pause', [...others, ...own], own[3])).toEqual([own[0]]);
});

it('puts a copy there at once, then once a day when something changed, and keeps three', async () => {
  const { backUpToFolder, pickBackupFolder } = load();
  expect(await pickBackupFolder(journal)).toBeNull();
  const [first] = names();
  expect(names()).toHaveLength(1);

  // The same day, and a day without a change.
  await journal.games.add({ title: 'Lantern Hollow' });
  await backUpToFolder(journal);
  expect(names()).toEqual([first]);
  later(1);
  await backUpToFolder(journal);
  expect(names()).toHaveLength(2);
  later(2);
  await backUpToFolder(journal);
  expect(names()).toHaveLength(2);

  for (const day of [3, 4]) {
    later(day);
    await journal.games.add({ title: `Game of day ${day}` });
    await backUpToFolder(journal);
  }
  expect(names()).toHaveLength(3);
  expect(names()).not.toContain(first);
});

it('keeps the older copies when a new one is cut short, and tries again', async () => {
  const { backUpToFolder, pickBackupFolder } = load();
  for (const day of [0, 1, 2]) {
    later(day);
    await journal.games.add({ title: `Game ${day}` });
    await (day === 0 ? pickBackupFolder(journal) : backUpToFolder(journal));
  }
  const before = names();
  expect(before).toHaveLength(3);
  const { at } = mockMark.now!;
  later(3);
  await journal.games.add({ title: 'One more' });
  mockFolder.cuts = true;
  await backUpToFolder(journal);
  expect(names()).toEqual(expect.arrayContaining(before));
  expect(mockMark.now?.at).toBe(at);
  mockFolder.cuts = false;
  await backUpToFolder(journal);
  expect(mockMark.now?.at).not.toBe(at);
  expect(names()).toHaveLength(3);
});

it('does nothing without a folder, or with one that is gone', async () => {
  const { backUpToFolder } = load();
  await backUpToFolder(journal);
  mockFolder.is = 'lost';
  await backUpToFolder(journal);
  expect(names()).toEqual([]);
});
