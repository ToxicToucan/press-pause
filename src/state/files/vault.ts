/**
 * Says when the Obsidian folder is looked at, and how that went. What happens then is in
 * src/storage/vault.ts.
 */

import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { appInfo } from '@/config/app-info';
import { pageKey } from '@/domain/writing/notepad';
import { toFileName } from '@/domain/files/obsidian';
import { recordFile } from '@/storage/folder-sync';
import type { Journal } from '@/storage/journal';
import { keepInVault, type VaultDisk, type VaultNews } from '@/storage/vault';

import { autoCopies } from './auto-copies';
import { draftKeeperOf } from '@/state/drafts';
import { vaultFolder } from './vault-folder';

/** How the switch "Keep notes in Obsidian" is doing. */
type VaultState =
  | { is: 'off' }
  /** Nothing is known yet, or it is looking right now. */
  | { is: 'working' }
  | { is: 'on'; vault: string; isVault: boolean; news: VaultNews; at: Date }
  /** The folder can't be reached, or was picked on another phone. */
  | { is: 'lost' }
  /** The folder is there, and everything that was in it isn't. */
  | { is: 'gone'; vault: string }
  | { is: 'failed' };

/** Whether this build can keep a folder at all. */
export const canKeepVault = vaultFolder !== null;

const folder = toFileName(appInfo.name);
/** The first page is open by then. */
const startsAfter = 1500;
/** The player has stopped for a moment. */
const settles = 3000;
/** For what had to wait while it was being written in the app. */
const triesAgain = 10_000;
/** Long enough to finish a word in. */
const writes = 2500;

let state: VaultState = { is: 'off' };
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
const show = (next: VaultState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

export const useVault = () => useSyncExternalStore(subscribe, () => state);
/** Goes up when words from Obsidian came in for this page, such as `entry/<id>`. */
export const useArrivals = (page: string | undefined) =>
  useSyncExternalStore(subscribe, () => (page && arrivals.get(page)) || 0);
/** Nothing comes in for this page until what this returns is called. */
export function holdPage(page: string): () => void {
  held.push(page);
  return () => void held.splice(held.indexOf(page), 1);
}
/** Called for each letter of a page that saves by itself. */
export const noteLetter = () => {
  lastLetter = Date.now();
};

/** The last thing that was asked of the folder. The next one waits for it. */
let queue: Promise<unknown> = Promise.resolve();
/** What the journal looked like after the last time. */
let seen: { journal: Journal; edition: number } | null = null;

/** Each call by name, because what iOS hands over can't be copied like an object of our own. */
const diskOf = (native: NonNullable<typeof vaultFolder>): VaultDisk => ({
  list: () => native.list(),
  read: (path) => native.read(path),
  size: (path) => native.size(path),
  write: (path, text) => native.write(path, text),
  writePicture: (path, base64) => native.writePicture(path, base64),
  remove: (path) => native.remove(path),
});

/** Looks into the folder once, and says how that went. */
async function look(journal: Journal, startsOver: boolean): Promise<void> {
  if (!vaultFolder) return;
  if ((await journal.settings.get('keepsInVault')) !== 'on') return show({ is: 'off' });
  try {
    const opened = await vaultFolder.open(folder, recordFile);
    if (!opened?.isOpen) return show({ is: 'lost' });
    const vault = opened.name ?? folder;
    const keeper = draftKeeperOf(journal.drafts);
    const news = await keepInVault(
      journal,
      diskOf(vaultFolder),
      {
        digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
        findPicture: async (id) => (await journal.games.findPhoto(id))?.data ?? null,
        // Every form of a game has the game in its name, and none of them writes its free page.
        isOpen: (page) =>
          Date.now() - lastLetter < writes ||
          held.includes(pageKey(page)) ||
          (page.kind !== 'notes' && keeper.isOpen(page.id)),
        startsOver,
      },
      folder,
    );
    for (const page of news.arrived) arrivals.set(page, (arrivals.get(page) ?? 0) + 1);
    seen = { journal, edition: journal.edition() };
    show(
      news.isGone
        ? { is: 'gone', vault }
        : { is: 'on', vault, isVault: opened.isVault ?? false, news, at: new Date() },
    );
  } catch {
    show({ is: 'failed' });
  }
}

/** Brings both sides up to date, after whatever is going on already. */
export function checkVault(journal: Journal, { startsOver = false } = {}): Promise<void> {
  const next = queue.then(() => look(journal, startsOver));
  queue = next.catch(() => undefined);
  return next;
}

/**
 * Lets the player pick the vault, and moves the notes there. The answer says why nothing happened, and is
 * null when it worked.
 */
export async function turnVaultOn(journal: Journal): Promise<'cancelled' | 'blocked' | null> {
  if (!vaultFolder) return 'blocked';
  const answer = await vaultFolder.pick();
  if (answer !== 'picked') return answer;
  show({ is: 'working' });
  // The whole journal as it is now, next to the copies of each day.
  await Promise.resolve()
    .then(() => autoCopies()?.make('update'))
    .catch(() => undefined);
  await journal.settings.set('keepsInVault', 'on');
  await checkVault(journal, { startsOver: true });
  return null;
}

/** Brings the last changes back and lets go of the folder. The files stay where they are. */
export async function turnVaultOff(journal: Journal): Promise<{ isUpToDate: boolean }> {
  await checkVault(journal);
  const now = state;
  const isUpToDate =
    now.is === 'on' && now.news.held.length + now.news.refused.length + now.news.waiting === 0;
  await journal.settings.set('keepsInVault', 'off');
  await vaultFolder?.forget().catch(() => undefined);
  show({ is: 'off' });
  return { isUpToDate };
}

/** Looks when the app opens and comes back, a moment after something was saved, and when the player leaves. */
export function followVault(journal: Journal): () => void {
  if (!vaultFolder) return () => undefined;
  const native = vaultFolder;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const soon = (wait: number, onlyIfChanged = false) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const isSame = seen?.journal === journal && seen.edition === journal.edition();
      if (stopped || (onlyIfChanged && isSame)) return;
      void check();
    }, wait);
  };
  const check = async () => {
    await checkVault(journal);
    if (!stopped && state.is === 'on' && state.news.held.length > 0) soon(triesAgain);
  };
  soon(startsAfter);
  const unsubscribe = journal.onChange(() => soon(settles, true));
  const away = AppState.addEventListener('change', (next) => {
    if (next === 'active') soon(0);
    if (next !== 'background') return;
    clearTimeout(timer);
    // A page saves its last letters now too, and the few seconds iOS gives are enough for both.
    void native
      .holdOn()
      .then(() => checkVault(journal))
      .catch(() => undefined)
      .finally(() => native.isDone().catch(() => undefined));
  });
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe();
    away.remove();
  };
}
