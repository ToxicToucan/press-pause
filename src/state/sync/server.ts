/** Talks to the sync server, and locks and unlocks what goes back and forth. */

import { latestSchemaVersion } from '@/storage/migrations';
import { SyncTrouble, type Incoming, type Remote, type SyncRecord } from '@/domain/sync/remote';

import { type Seal } from './seal';

const patience = 30_000;
/** Pictures can be large, and the internet slow. */
const picturePatience = 120_000;
/** As many as the server takes at once. */
const recordsAtOnce = 200;
const roomAtOnce = 800_000;

/** What is in a box. `schema` is the format of the journal it came from. */
type Letter = { schema: number } & SyncRecord;

export type SyncServer = ReturnType<typeof createServer>;

/**
 * Talks to the sync server. It turns records into locked boxes and back, and every way in which that can go
 * wrong into a `SyncTrouble`, which has words for the player.
 */
export function createServer(url: string, seal: Seal, ask: typeof fetch = (...args) => fetch(...args)) {
  /** What it answered, or null when what was asked for isn't there. */
  async function send(
    method: string,
    path: string,
    {
      body,
      headers = {},
      wait = patience,
    }: { body?: string; headers?: Record<string, string>; wait?: number } = {},
  ): Promise<string | null> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), wait);
    try {
      const answer = await ask(`${url}/v1/journal${path}`, {
        method,
        body,
        headers: { Authorization: `Bearer ${seal.token}`, 'X-Journal': seal.journal, ...headers },
        signal: stop.signal,
      });
      // The body can still stop halfway, so it is read before the time is up.
      const text = await answer.text();
      if (answer.ok) return text;
      if (answer.status === 401 || (answer.status === 404 && !path.startsWith('/pictures'))) {
        throw new SyncTrouble('noAccess');
      }
      if (answer.status === 507) throw new SyncTrouble('full');
      if (answer.status === 429) throw new SyncTrouble('later');
      if (answer.status === 404) return null;
      throw new SyncTrouble('offline');
    } catch (error) {
      throw error instanceof SyncTrouble ? error : new SyncTrouble('offline');
    } finally {
      clearTimeout(timer);
    }
  }

  const nameOf = ({ table, key }: SyncRecord) => seal.nameOf(table, key);

  const remote: Remote = {
    async since(seq) {
      const answer = JSON.parse((await send('GET', `/records?since=${seq}`))!) as {
        rows: [name: string, seq: number, box: string][];
        head: number;
        more: boolean;
      };
      const records: Incoming[] = [];
      for (const [name, at, box] of answer.rows) {
        const { schema, table, key, body } = JSON.parse(await seal.open(name, box)) as Letter;
        // Taking in what this version doesn't know would lose it without a word.
        if (schema > latestSchemaVersion) throw new SyncTrouble('oldApp');
        records.push({ table, key, body, seq: at });
      }
      return { records, head: answer.head, more: answer.more };
    },

    async save(changes) {
      // As many as fit in one go. What is left goes with the next one.
      const boxes: { name: string; base: number; box: string }[] = [];
      let room = 0;
      for (const { table, key, body, base } of changes.slice(0, recordsAtOnce)) {
        const name = nameOf({ table, key, body });
        const letter: Letter = { schema: latestSchemaVersion, table, key, body };
        const box = await seal.close(name, JSON.stringify(letter));
        room += box.length;
        if (boxes.length > 0 && room > roomAtOnce) break;
        boxes.push({ name, base, box });
      }
      const text = await send('POST', '/records', {
        body: JSON.stringify({ records: boxes }),
        headers: { 'Content-Type': 'application/json' },
      });
      const answer = JSON.parse(text!) as { saved: [name: string, seq: number][]; before: number };
      const seqOf = new Map(answer.saved);
      // A record that isn't in the answer was changed by another device meanwhile. It is looked at again in
      // the next round.
      const saved = changes.slice(0, boxes.length).flatMap(({ table, key, body }, at) => {
        const seq = seqOf.get(boxes[at].name);
        return seq === undefined ? [] : [{ table, key, body, seq }];
      });
      return { sent: boxes.length, saved, before: answer.before };
    },

    async putPicture(id, data) {
      const name = seal.nameOf('picture', id);
      await send('PUT', `/pictures/${name}`, {
        body: await seal.closePicture(name, data),
        wait: picturePatience,
      });
    },
    async getPicture(id) {
      const name = seal.nameOf('picture', id);
      const box = await send('GET', `/pictures/${name}`, { wait: picturePatience });
      return box === null ? null : seal.openPicture(name, box);
    },
    async dropPicture(id) {
      await send('DELETE', `/pictures/${seal.nameOf('picture', id)}`);
    },
  };

  return {
    ...remote,
    /** Starts a journal there. `invite` is the word that lets someone do that, for as long as there are no accounts. */
    async start(invite: string): Promise<void> {
      await send('PUT', '', { headers: { 'X-Invite': encodeURIComponent(invite.trim()) } });
    },
    /** Deletes the synced copy, for every device. */
    async erase(): Promise<void> {
      await send('DELETE', '');
    },
  };
}
