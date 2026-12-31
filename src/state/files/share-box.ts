/** What other apps shared with this one. */

import { useSyncExternalStore } from 'react';

import { Listeners } from '@/domain/basics/listeners';
import { toParcel, toSharedIn, type Parcel, type SharedIn } from '@/domain/files/shared-in';

import { readParcels, setParcelDone } from './share-files';
import { readPdfs, setPdfDone, takePdf } from './shared-pdfs';

/**
 * What other apps shared with this one, until the player says which game it is for. It isn't in the
 * journal, so it stays out of backups.
 */
let waiting: SharedIn[] | undefined;
/** Came in the link itself, because this copy of the app has no folder to share. */
const told: Parcel[] = [];
const done = new Set<string>();
/** The share sheet just opened the app, so the page has to show, whatever arrived. */
let isAsked = false;

const listeners = new Listeners();
const openers = new Set<() => void>();

function set(next: SharedIn[]) {
  waiting = next;
  listeners.tell();
}

/** Looks again. True when the page has something to show. */
export async function lookForShared(): Promise<boolean> {
  const files = await readParcels().catch(() => []);
  const all = [...files, ...told.filter(({ id }) => !files.some((file) => file.id === id))];
  const pdfs = await readPdfs().catch(() => []);
  const next = [...all.flatMap((parcel) => toSharedIn(parcel) ?? []), ...pdfs].filter(
    ({ id }) => !done.has(id),
  );
  // The one that was just shared comes first.
  set(next.sort((a, b) => b.at - a.at));
  const asked = isAsked;
  isAsked = false;
  return asked || next.length > 0;
}

/** Done with it, or not wanted. `putBack` undoes it until the app starts again. */
export function dropShared(id: string): void {
  done.add(id);
  setParcelDone(id, true);
  setPdfDone(id, true);
  set((waiting ?? []).filter((shared) => shared.id !== id));
}

/** Undo for something that was shared into the app: it waits to be filed again. */
export async function putBack(id: string): Promise<void> {
  done.delete(id);
  setParcelDone(id, false);
  setPdfDone(id, false);
  await lookForShared();
}

/**
 * Takes the link that the share sheet opens the app with, or a PDF sent to it. False for any other link. The page isn't
 * opened from here, or it would open twice when the app also finds the files.
 */
export function takeShareLink(link: string): boolean {
  // Android gives the address in the other app. modules/share-in has the file already.
  if (takePdf(link) || link.startsWith('content://')) {
    // The same file can come again, and then it isn't the one that was put away.
    return ask();
  }
  const found = /^\w+:\/\/\/?shared\/?(?:\?([^#]*))?$/.exec(link);
  if (!found) return false;
  const said = new URLSearchParams(found[1] ?? '');
  const parcel = toParcel({
    ...Object.fromEntries(said),
    at: Date.now(),
    pictures: [],
  });
  if (parcel && !done.has(parcel.id) && !told.some(({ id }) => id === parcel.id)) told.push(parcel);
  return ask();
}

function ask(): true {
  isAsked = true;
  openers.forEach((open) => open());
  return true;
}

export function onShareLink(open: () => void): () => void {
  openers.add(open);
  return () => openers.delete(open);
}

/** Undefined until the first look is over. */
export const useSharedIn = () => useSyncExternalStore(listeners.add, () => waiting);
