/** Backups and Excel files that were opened with the app from the Files app. */

import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, type RefObject } from 'react';

import { appInfo } from '@/config/app-info';

/** iOS mostly puts a copy here of a file that is opened with the app. */
const inbox = 'Inbox';

/**
 * The page for a file that was sent here from Files or a share sheet. Null for any other address.
 * iOS sometimes gives the address of the file itself instead of a copy, such as for a file the app is
 * sharing right now. Then the whole address goes along.
 */
export function pageForFile(address: string): string | null {
  if (!/^file:\/\/\/[^?#]+$/.test(address)) return null;
  const page = /\.(xlsx|csv)$/i.test(address) ? 'spreadsheet' : 'backup';
  const copy = address.match(/\/Documents\/Inbox\/([^/]+)$/);
  // iOS leaves & and + in a file's name as they are, and in a link those mean something else.
  return `/${page}?opened=${copy ? copy[1].replace(/[&+=]/g, encodeURIComponent) : encodeURIComponent(address)}`;
}

/** The address with each odd letter written as iOS wants it, however often it was decoded on the way. */
export function toAddress(text: string): string {
  let plain = text;
  try {
    plain = decodeURIComponent(text);
  } catch {
    // It has a percent sign of its own.
  }
  return encodeURI(plain).replace(/[?#]/g, encodeURIComponent);
}

/**
 * Reads a file that was opened with the app, and then lets go of the copy iOS made. A file that is not
 * such a copy is only read, never deleted.
 */
export async function readOpened<T>(name: string, read: (file: File) => Promise<T>): Promise<T> {
  if (name.startsWith('file:///')) return read(new File(toAddress(name)));
  if (name.includes('/') || name.startsWith('.')) throw new Error('Not a file that was opened with the app.');
  const file = new File(Paths.document, inbox, name);
  try {
    return await read(file);
  } finally {
    if (file.exists) file.delete();
  }
}

/** Runs once for each file that the page is opened with, as soon as the page isn't `busy` any more. */
export function useOpenedFile(busy: RefObject<boolean>, onOpen: (name: string) => void) {
  const { opened } = useLocalSearchParams<{ opened?: string }>();
  const open = useEffectEvent(async (name: string) => {
    // Sharing a file with the app itself opens it while the share sheet is still going away.
    for (let turn = 0; busy.current && turn < 50; turn++) await new Promise((done) => setTimeout(done, 100));
    onOpen(name);
  });
  useEffect(() => {
    if (!opened) return;
    // The same name can come again, so it doesn't stay in the address.
    router.setParams({ opened: undefined });
    void open(opened);
  }, [opened]);
}

/** Shown under the button, because the iPhone's file picker gives a sideloaded app nothing. Seen on the owner's iPhone. */
export const otherWay = (kind: 'backup' | 'spreadsheet' | 'PDF') =>
  `If nothing happens after Open, find the ${kind} in the Files app. Hold it, tap Share and pick ${appInfo.name}.`;

/** iOS says the same when the player closes the picker and when it keeps the file to itself. */
export const nothingPicked = 'No file came back, and nothing has changed.';
