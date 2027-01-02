/**
 * Opens the journal when the app starts and keeps it for all screens. It also starts what runs
 * beside them: the daily copy, the widget, Obsidian and the sync.
 */

import { randomUUID } from 'expo-crypto';
import { AppState } from 'react-native';
import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';

import { fingerprint } from '@/state/files/fingerprint';
import { autoCopies } from '@/state/files/auto-copies';
import { dropOpened, safetyCopies } from '@/state/files/backup-files';
import { followFolderBackup } from '@/state/files/folder-backup';
import { pdfsInBackup } from '@/state/files/pdfs-in-backup';
import { followVault } from '@/state/files/vault';
import { followSync } from '@/state/sync/sync';
import { dropOldVoices } from '@/state/listen/voice-files';
import { openExpoDriver } from '@/storage/expo-driver';
import { openJournal, type Journal } from '@/storage/journal';

import { followJournal } from './glance';
import { JournalContext } from './journal-context';

/** What happens once, each time the app starts. */
const openOnDevice = async () => {
  const journal = await openJournal(
    await openExpoDriver(),
    {
      now: () => new Date(),
      newId: randomUUID,
      digest: fingerprint,
    },
    async () => autoCopies()?.make('update'),
    pdfsInBackup,
  );
  // The app may have stopped in the middle of a restore. The journal is whole either way.
  await journal.backup.settle(safetyCopies).catch(() => undefined);
  try {
    dropOpened();
    dropOldVoices();
  } catch {
    // They are in the cache, so iOS clears them.
  }
  return journal;
};

/** The first pages are open by then, and a copy takes the storage for a moment. */
const copyWaits = 5000;

/** Makes the copy of the day soon after the app opens or comes back. One that fails is tried again next time. */
function useDailyCopy(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        Promise.resolve()
          .then(() => autoCopies()?.makeIfDue())
          .catch(() => undefined);
      }, copyWaits);
    };
    soon();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') soon();
      else clearTimeout(timer);
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [isOpen]);
}

type Props = PropsWithChildren<{
  open?: () => Promise<Journal>;
  renderError: (error: Error, retry: () => void) => ReactNode;
  onSettled?: () => void;
}>;

/**
 * Shows nothing until the journal is open, and an error with a button to try again when it won't
 * open. `open` is there so tests can give a journal of their own.
 */
export function JournalProvider({ children, open = openOnDevice, renderError, onSettled }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [journal, setJournal] = useState<Journal | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let abandoned = false;
    let opened: Journal | null = null;
    open()
      .then((result) => {
        if (abandoned) return result.close();
        opened = result;
        setJournal(result);
      })
      .catch((reason: unknown) => {
        if (!abandoned) setError(reason instanceof Error ? reason : new Error(String(reason)));
      })
      .finally(() => {
        if (!abandoned) onSettled?.();
      });
    return () => {
      abandoned = true;
      void opened?.close();
    };
  }, [attempt, open, onSettled]);
  useDailyCopy(journal !== null);
  useEffect(() => (journal ? followJournal(journal) : undefined), [journal]);
  useEffect(() => (journal ? followVault(journal) : undefined), [journal]);
  useEffect(() => (journal ? followFolderBackup(journal) : undefined), [journal]);
  useEffect(() => (journal ? followSync(journal) : undefined), [journal]);

  if (error) {
    return renderError(error, () => {
      setError(null);
      setAttempt((count) => count + 1);
    });
  }
  // The splash screen is still up at this point.
  if (!journal) return null;
  return <JournalContext value={journal}>{children}</JournalContext>;
}
