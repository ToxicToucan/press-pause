import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { appInfo } from '@/config/app-info';

/** iOS puts a copy here of every file that is opened with the app. */
const inbox = 'Inbox';

/**
 * The page for a file that was sent here from Files or a share sheet. Null for any other address.
 * Only the name goes along, so a link from somewhere else can't point at a file outside that folder.
 */
export function pageForFile(address: string): string | null {
  const found = address.match(/^file:\/\/.*\/Documents\/Inbox\/([^/?#]+)$/);
  if (!found) return null;
  const page = /\.(xlsx|csv)$/i.test(found[1]) ? 'spreadsheet' : 'backup';
  // iOS leaves & and + in a file's name as they are, and in a link those mean something else.
  return `/${page}?opened=${found[1].replace(/[&+=]/g, encodeURIComponent)}`;
}

/** Reads a file that was opened with the app, and then lets go of the copy. */
export async function readOpened<T>(name: string, read: (file: File) => Promise<T>): Promise<T> {
  if (name.includes('/') || name.startsWith('.')) throw new Error('Not a file that was opened with the app.');
  const file = new File(Paths.document, inbox, name);
  try {
    return await read(file);
  } finally {
    if (file.exists) file.delete();
  }
}

/** Runs once for each file that the page is opened with. */
export function useOpenedFile(onOpen: (name: string) => void) {
  const { opened } = useLocalSearchParams<{ opened?: string }>();
  const open = useEffectEvent(onOpen);
  useEffect(() => {
    if (!opened) return;
    // The same name can come again, so it doesn't stay in the address.
    router.setParams({ opened: undefined });
    open(opened);
  }, [opened]);
}

/** Shown under the button, because the iPhone's file picker gives a sideloaded app nothing. Seen on the owner's iPhone. */
export const otherWay = (kind: 'backup' | 'spreadsheet') =>
  `If nothing happens after Open, find the ${kind} in the Files app. Hold it, tap Share and pick ${appInfo.name}.`;

/** iOS says the same when the player closes the picker and when it keeps the file to itself. */
export const nothingPicked = 'No file came back, and nothing has changed.';
