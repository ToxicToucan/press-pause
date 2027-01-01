import { shareAsync } from 'expo-sharing';

import { shareFile } from '@/state/files/backup-files';

/** The files of the phone, by their address. */
const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    async write(text: string) {
      mockFiles.set(this.uri, text);
    }
  }
  return { File, Paths: { cache: 'file:///cache', document: 'file:///documents' } };
});
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-crypto', () => ({}));

afterEach(() => jest.useRealTimers());

it('keeps a file while it is shared again right after the share sheet was closed', async () => {
  jest.useFakeTimers();
  await shareFile('Journal', 'json', 'first');
  jest.advanceTimersByTime(5_000);

  let close = () => {};
  jest.mocked(shareAsync).mockImplementationOnce(() => new Promise<void>((done) => (close = done)));
  const second = shareFile('Journal', 'json', 'second');
  // The player looks for a folder for longer than the first file had left.
  await jest.advanceTimersByTimeAsync(60_000);
  expect([...mockFiles]).toEqual([['file:///cache/Journal.json', 'second']]);

  close();
  await second;
  jest.advanceTimersByTime(14_000);
  expect(mockFiles.size).toBe(1);
  jest.advanceTimersByTime(2_000);
  expect(mockFiles.size).toBe(0);
});
