/** Where the phone keeps the copies the app makes by itself. */

import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { defaultDatabaseDirectory } from 'expo-sqlite';

import { createCopyKeeper, type CopyKeeper } from '@/storage/copies';
import { journalFile, openFile } from '@/storage/expo-driver';

/** SQLite wants a plain path, and the files have addresses. */
const plain = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, '')).replace(/\/$/, '');

let keeper: CopyKeeper | null = null;

/** The copies the app makes by itself, in its own folder. Null where that can't be done. */
export function autoCopies(): CopyKeeper | null {
  if (keeper) return keeper;
  const folder = new Directory(Paths.document, 'copies');
  folder.create({ intermediates: true, idempotent: true });
  const inside = plain(folder.uri);
  keeper = createCopyKeeper(
    {
      journal: `${plain(defaultDatabaseDirectory)}/${journalFile}`,
      path: (name) => `${inside}/${name}`,
      open: (name) => openFile(name, inside),
      remove: (name) => {
        for (const end of ['', '-wal', '-shm', '-journal']) {
          const file = new File(folder, name + end);
          if (file.exists) file.delete();
        }
      },
    },
    { now: () => new Date(), digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text) },
  );
  return keeper;
}
