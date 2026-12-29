/**
 * Pages that hold words of their own while they are written on. What comes in from elsewhere, such as
 * Obsidian or another device, waits for them, and tells them to read again once it is there.
 */

import { useSyncExternalStore } from 'react';

/** Long enough to finish a word in. */
const writes = 2500;

/** How often each page got new words, so that one which holds its own words reads them again. */
const arrivals = new Map<string, number>();
/** Pages that are open in a text box over their form. */
const held: string[] = [];
let lastLetter = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Goes up when words from elsewhere came in for this page, such as `entry/<id>`. */
export const useArrivals = (page: string | undefined) =>
  useSyncExternalStore(subscribe, () => (page && arrivals.get(page)) || 0);

export function noteArrivals(pages: string[]): void {
  if (pages.length === 0) return;
  for (const page of pages) arrivals.set(page, (arrivals.get(page) ?? 0) + 1);
  listeners.forEach((listener) => listener());
}

/** Nothing comes in for this page until what this returns is called. */
export function holdPage(page: string): () => void {
  held.push(page);
  return () => void held.splice(held.indexOf(page), 1);
}

/** Called for each letter of a page that saves by itself. */
export const noteLetter = () => {
  lastLetter = Date.now();
};

export const isTyping = () => Date.now() - lastLetter < writes;
export const isHeld = (page: string) => held.includes(page);
/** The same for any page about this record. */
export const isHeldFor = (id: string) => held.some((page) => page.endsWith(`/${id}`));
