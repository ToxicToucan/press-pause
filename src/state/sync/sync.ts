/**
 * Says when the journal syncs, and how that went. What happens then is in exchange.ts. Nothing here
 * runs until the player turns it on.
 */

import { getRandomBytes } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { Listeners } from '@/domain/basics/listeners';
import { appInfo } from '@/config/app-info';
import { ValidationError } from '@/domain/basics/errors';
import { readCode, toCode } from '@/domain/sync/code';
import { SyncTrouble, type SyncProblem } from '@/domain/sync/remote';
import { sayWhyNot } from '@/domain/sync/words';
import { draftKeeperOf } from '@/state/drafts';
import { autoCopies } from '@/state/files/auto-copies';
import { vaultFolder } from '@/state/files/vault-folder';
import { isHeldFor, isTyping, noteArrivals } from '@/state/pages-being-written';
import type { Journal } from '@/storage/journal';

import { exchange, fetchPictures } from './exchange';
import { fromBase64Url, makeSeal, toBase64Url } from './seal';
import { createServer, type SyncServer } from './server';

/** Whether this build has a server to sync with. */
export const canSync = appInfo.syncUrl !== '';

export type SyncState =
  | { is: 'off' }
  /** It is looking right now, or nothing is known yet. */
  | { is: 'working' }
  | {
      is: 'on';
      at: string | null;
      /** Something new has to wait until a page that is open is closed. */
      isHeld: boolean;
      /** Pictures that still have to come. */
      pictures: number;
    }
  /** The journal here was replaced, and the player has to say which one counts. */
  | { is: 'replaced' }
  | { is: 'stopped'; problem: SyncProblem | 'unknown'; at: string | null };

/** The first page is open by then. */
const startsAfter = 1500;
/** The player has stopped for a moment. */
const settles = 3000;
const looksEvery = 60_000;
/** For what had to wait while it was being written on. */
const triesAgain = 10_000;
/** For what won't be better in a minute, such as no room left. */
const restsFor = 15 * 60_000;

let state: SyncState = { is: 'off' };
const listeners = new Listeners();
const show = (next: SyncState) => {
  state = next;
  listeners.tell();
};
export const useSync = () => useSyncExternalStore(listeners.add, () => state);

/** What was asked for and isn't done yet. One thing goes at a time. */
let waiting = 0;
let queue: Promise<unknown> = Promise.resolve();
/** Lets one piece of work finish before the next begins, so two rounds of the sync never mix. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  waiting++;
  const next = queue.then(work).finally(() => waiting--);
  queue = next.catch(() => undefined);
  return next;
}

let known: { secret: string; server: SyncServer } | null = null;
/** The way to the server for this secret. Making the keys takes a moment, so they are kept. */
async function serverFor(secret: string): Promise<SyncServer> {
  if (known?.secret !== secret) {
    known = { secret, server: createServer(appInfo.syncUrl, await makeSeal(fromBase64Url(secret))) };
  }
  return known.server;
}

/** The pages of Notepad mode and the free page of a game, by the table they are in. */
const pageKinds: Record<string, string> = {
  library_entries: 'notes',
  entries: 'entry',
  people: 'person',
  places: 'place',
  thoughts: 'thought',
  script_parts: 'script',
};

/** What the journal looked like when everything in it was sent. */
let seen: { journal: Journal; edition: number } | null = null;
const isUnchanged = (journal: Journal) => seen?.journal === journal && seen.edition === journal.edition();

/** One round. Throws when it can't be done. */
async function round(journal: Journal, { replaces = false } = {}): Promise<void> {
  const { sync, drafts } = journal;
  const link = await sync.link();
  if (!link) return show({ is: 'off' });
  if (link.paused && !replaces) return show({ is: 'replaced' });
  const server = await serverFor(link.secret);
  const keeper = draftKeeperOf(drafts);
  // No page writes a setting letter by letter.
  const isOpen = (table: string, ids: string[]) =>
    table !== 'settings' && (isTyping() || ids.some((id) => isHeldFor(id) || keeper.isOpen(id)));
  const { done, arrived, sentAll } = await exchange(sync, server, {
    isUnchanged: isUnchanged(journal),
    edition: journal.edition,
    ...(replaces ? { replaces } : { isOpen }),
  });
  if (replaces) keeper.startOver();
  noteArrivals(arrived.flatMap(({ table, key }) => (pageKinds[table] ? [`${pageKinds[table]}/${key}`] : [])));
  if (!done) return show({ is: 'on', at: link.lastAt, isHeld: true, pictures: 0 });
  const at = new Date().toISOString();
  await sync.noteDone();
  // Noting that it is done was a save too.
  seen = sentAll === undefined ? null : { journal, edition: sentAll + 1 };
  const missing = await sync.waitingPictures();
  show({ is: 'on', at, isHeld: false, pictures: missing.length });
  if (missing.length === 0) return;
  // Whatever else is asked for goes first.
  const left = await fetchPictures(sync, server, () => waiting <= 1);
  show({ is: 'on', at, isHeld: false, pictures: left });
}

/** One round of the sync. It never throws: what went wrong is shown on the Sync page instead. */
async function lookOnce(journal: Journal): Promise<void> {
  try {
    await round(journal);
  } catch (error) {
    const link = await journal.sync.link().catch(() => null);
    const problem = error instanceof SyncTrouble ? error.problem : 'unknown';
    show({ is: 'stopped', problem, at: link?.lastAt ?? null });
  }
}

/** Why a button did nothing, for the player. */
export const whyNot = (error: unknown, action: Parameters<typeof sayWhyNot>[1]): string =>
  error instanceof ValidationError
    ? error.message
    : sayWhyNot(error instanceof SyncTrouble ? error.problem : 'unknown', action);

/** Brings both sides up to date, after whatever is going on already. */
export const syncNow = (journal: Journal): Promise<void> => inTurn(() => lookOnce(journal));

/** The first device: starts a synced copy and sends the journal there. */
export const startSync = (journal: Journal, invite: string): Promise<void> =>
  inTurn(async () => {
    const secret = toBase64Url(getRandomBytes(16));
    await (await serverFor(secret)).start(invite);
    await journal.sync.connect(secret);
    show({ is: 'working' });
    await lookOnce(journal);
  });

/** Whether this device can put its own journal aside before another one takes its place. */
export const keepsCopies = () => autoCopies() !== null;

/**
 * A copy of the whole journal as it is now, next to the ones of each day. Without it nothing goes on,
 * unless there is only the sample game to lose.
 */
async function copyFirst(journal: Journal): Promise<void> {
  await draftKeeperOf(journal.drafts).settle();
  if (await journal.sync.hasOwnGames()) await autoCopies()?.make('sync');
}

/**
 * Another device. `replace` takes over what the others have, and `together` puts both journals into one.
 * Throws when the code is wrong or nobody answers, and then nothing has changed.
 */
export const joinSync = (journal: Journal, code: string, how: 'replace' | 'together'): Promise<void> =>
  inTurn(async () => {
    const secret = toBase64Url(readCode(code));
    // Finds out whether there is a journal behind this code.
    await (await serverFor(secret)).since(Number.MAX_SAFE_INTEGER);
    await copyFirst(journal);
    await journal.sync.connect(secret, how === 'replace');
    show({ is: 'working' });
    if (how === 'together') return lookOnce(journal);
    try {
      await round(journal, { replaces: true });
    } catch (error) {
      if ((await journal.sync.link())?.paused) {
        await journal.sync.disconnect();
        show({ is: 'off' });
        throw error;
      }
      // The journal is here already, and only the rest went wrong.
      await lookOnce(journal);
    }
  });

/** After a backup was restored: either it goes to all devices, or what they have comes back here. */
export const settleReplaced = (journal: Journal, choice: 'keep' | 'back'): Promise<void> =>
  inTurn(async () => {
    if (choice === 'keep') {
      await journal.sync.resume();
      return lookOnce(journal);
    }
    await copyFirst(journal);
    await round(journal, { replaces: true });
  });

/** Lets go of the other devices. The journal stays here, and the synced copy stays for them. */
export const turnSyncOff = (journal: Journal): Promise<void> =>
  inTurn(async () => {
    if (state.is === 'on') await lookOnce(journal);
    await journal.sync.disconnect();
    show({ is: 'off' });
  });

/** Deletes the synced copy, so no other device can sync with it any more. Each keeps its own journal. */
export const eraseSync = (journal: Journal): Promise<void> =>
  inTurn(async () => {
    const link = await journal.sync.link();
    if (link) {
      try {
        await (await serverFor(link.secret)).erase();
      } catch (error) {
        // Another device was first.
        if (!(error instanceof SyncTrouble && error.problem === 'noAccess')) throw error;
      }
    }
    await journal.sync.disconnect();
    show({ is: 'off' });
  });

/** The code for another device. Whoever has it can read everything. */
export async function readSyncCode(journal: Journal): Promise<string | null> {
  const link = await journal.sync.link();
  return link && toCode(fromBase64Url(link.secret));
}

/**
 * Looks when the app opens and comes back, a moment after something was saved, when the player leaves, and
 * now and then in between.
 */
export function followSync(journal: Journal): () => void {
  if (!canSync) return () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let isAway = false;
  /** Something was saved since the last look began. */
  let isDue = false;
  const soon = (wait: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void look(), wait);
  };
  /** How long to wait after how it went. */
  const pause = () => {
    if (state.is === 'on' && state.isHeld) return triesAgain;
    if (state.is === 'on' && isDue) return settles;
    return state.is === 'stopped' && state.problem !== 'offline' ? restsFor : looksEvery;
  };
  const look = async () => {
    isDue = false;
    await syncNow(journal);
    if (!stopped && !isAway && state.is !== 'off') soon(pause());
  };
  soon(startsAfter);
  const unsubscribe = journal.onChange(() => {
    const canGo = state.is === 'on' || (state.is === 'stopped' && state.problem === 'offline');
    if (!canGo || isAway || isUnchanged(journal)) return;
    isDue = true;
    soon(settles);
  });
  const away = AppState.addEventListener('change', (next) => {
    if (next === 'active') {
      isAway = false;
      soon(0);
    }
    if (next !== 'background') return;
    isAway = true;
    clearTimeout(timer);
    if (state.is === 'off') return;
    // iOS gives a few seconds, which is enough for the last words.
    void Promise.resolve(vaultFolder?.holdOn())
      .then(() => syncNow(journal))
      .catch(() => undefined)
      .finally(() => vaultFolder?.isDone().catch(() => undefined));
  });
  return () => {
    stopped = true;
    show({ is: 'off' });
    clearTimeout(timer);
    unsubscribe();
    away.remove();
  };
}
