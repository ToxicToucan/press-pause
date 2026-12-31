/**
 * One round of syncing: first take in what is new there, then send what is new here. Taking in comes
 * first, so changes are put together on this device before they go out.
 */

import type { Incoming, Outgoing, Remote } from '@/domain/sync/remote';
import type { SyncRepository, TakeInOptions } from '@/storage/sync';

export type ExchangeResult = {
  /** False when a page is open for writing that something new belongs on. */
  done: boolean;
  arrived: { table: string; key: string }[];
  /** The edition of the journal in which there was nothing left to send. Left out when it may have more by now. */
  sentAll?: number;
};

/** Two devices that save at the same moment get in each other's way once or twice, not forever. */
const mostRounds = 8;

/** Everything new there, in one go: a page of it can point at something on the next page. */
async function readAll(remote: Remote, from: number) {
  const records = new Map<string, Incoming>();
  let cursor = from;
  for (;;) {
    const page = await remote.since(cursor);
    // The same record can come twice when it was saved again in between.
    for (const record of page.records) {
      records.set(`${record.table}\n${record.key}`, record);
      cursor = record.seq;
    }
    if (!page.more) return { records: [...records.values()], cursor: Math.max(cursor, page.head) };
  }
}

const isPicture = ({ table }: Outgoing) => table === 'pictures';

/**
 * `isUnchanged` says that nothing was saved here since the last time, so there is nothing to look for.
 * `edition` gives the edition of the journal, which goes up with each save.
 */
export async function exchange(
  sync: SyncRepository,
  remote: Remote,
  {
    isUnchanged = false,
    edition = () => 0,
    ...options
  }: TakeInOptions & { isUnchanged?: boolean; edition?: () => number } = {},
): Promise<ExchangeResult> {
  const arrived: ExchangeResult['arrived'] = [];
  let replaces = options.replaces ?? false;
  const atStart = edition();
  for (let round = 0; round < mostRounds; round++) {
    const link = await sync.link();
    if (!link || (link.paused && !replaces)) return { done: false, arrived };
    let cursor = replaces ? 0 : link.cursor;
    const news = await readAll(remote, cursor);
    if (news.records.length > 0 || news.cursor !== cursor || replaces) {
      const taken = await sync.takeIn(news.records, news.cursor, { ...options, replaces });
      if (!taken.done) return { done: false, arrived };
      arrived.push(...taken.arrived);
      cursor = news.cursor;
      replaces = false;
    }

    if (isUnchanged && arrived.length === 0) return { done: true, arrived, sentAll: atStart };
    const sentAll = edition();
    let changes: Outgoing[] = await sync.changes();
    if (changes.length === 0) return { done: true, arrived, sentAll };
    let missed = false;
    while (changes.length > 0 && !missed) {
      // A picture has to be there before anything says so.
      const { sent, saved, before } = await sendNext(sync, remote, changes);
      missed = before !== cursor || saved.length < sent;
      // Without anything missed, what comes next from the server is only what was just sent.
      if (!missed) cursor = saved.at(-1)?.seq ?? cursor;
      await sync.noteSent(saved, missed ? null : cursor);
      for (const { table, key, body } of saved) {
        if (table === 'pictures' && !body) await remote.dropPicture(key);
      }
      changes = changes.slice(sent);
    }
    // The player can have written on while this was on its way, so the next round looks again.
    if (!missed) return { done: true, arrived };
  }
  return { done: false, arrived };
}

const picturesAtOnce = 10;

/**
 * Sends the next few changes. Pictures go before the records that show them, and separately, since they are
 * large.
 */
async function sendNext(sync: SyncRepository, remote: Remote, changes: Outgoing[]) {
  // Few at a time, so a slow upload that stops halfway doesn't start over.
  const first = changes.findIndex((change) => !isPicture(change) || !change.body);
  const pictures = changes.slice(0, first < 0 ? picturesAtOnce : Math.min(first, picturesAtOnce));
  for (const { key } of pictures) {
    const data = await sync.readPicture(key);
    if (data) await remote.putPicture(key, data);
  }
  return remote.save(pictures.length > 0 ? pictures : changes);
}

/** Fetches the pictures that are missing here. Gives back how many still are. */
export async function fetchPictures(
  sync: SyncRepository,
  remote: Remote,
  goesOn: () => boolean = () => true,
): Promise<number> {
  const waiting = await sync.waitingPictures();
  let left = waiting.length;
  for (const [index, id] of waiting.entries()) {
    if (!goesOn()) break;
    const data = await remote.getPicture(id);
    const isLast = index === waiting.length - 1 || index % picturesAtOnce === picturesAtOnce - 1;
    if (data !== null) {
      await sync.putPicture(id, data, isLast);
      left--;
    }
  }
  return left;
}
