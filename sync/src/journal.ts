/**
 * One synced journal. The server only sees locked boxes: it can't tell a note from a game, and
 * doesn't know who wrote it. It numbers every change, and refuses one that was made to an older
 * version than the one it has. The device then puts the two together and sends the result.
 */

/** The part of a Durable Object's storage that this needs, so that tests can bring their own. */
export type Sql = {
  exec<Row extends Record<string, SqlStorageValue>>(
    query: string,
    ...values: (string | number)[]
  ): Iterable<Row>;
};

export const problems = {
  bad_request: 400,
  no_access: 401,
  not_found: 404,
  too_large: 413,
  /** This journal wrote as much today as one may. It goes on tomorrow. */
  slow_down: 429,
  /** This journal has no room left. */
  full: 507,
} as const;
export type Problem = keyof typeof problems;

export class SyncError extends Error {
  readonly problem: Problem;
  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}

/** A change to one record. `base` is the number of the version it was made to, 0 for a new one. */
export type Change = { name: string; base: number; box: string };

export const limits = {
  /** A record with a very large drawn map. */
  box: 1_500_000,
  /** Records in one request, both ways. */
  records: 500,
  /** One answer. The first record always fits. */
  answer: 2_000_000,
  picture: 8_000_000,
  /** A row holds 2 MB at least, so pictures are cut up. */
  piece: 1_000_000,
  /** Cloudflare's free plan stops at 100,000 rows a day for the whole account, game lookup included. */
  rowsPerDay: 60_000,
  /** The free plan has 1 GB for each object. */
  room: 900_000_000,
};
type Limits = typeof limits;

const day = 24 * 3_600_000;
const isName = (name: unknown): name is string => typeof name === 'string' && /^[\w-]{22}$/.test(name);
const isBox = (box: unknown): box is string => typeof box === 'string' && /^[\w+/-]+=*$/.test(box);

/** Everything the server can do with one journal: take in locked boxes, and give out those that are new. */
export function createJournal(sql: Sql, allowed: Limits = limits, now: () => number = Date.now) {
  const first = <Row extends Record<string, SqlStorageValue>>(
    query: string,
    ...values: (string | number)[]
  ) => [...sql.exec<Row>(query, ...values)][0] ?? null;

  // Looking for a journal that isn't there must not write anything, or anyone could fill the server.
  const exists = () => first("SELECT 1 AS yes FROM sqlite_master WHERE name = 'about'") !== null;
  const about = (key: string) =>
    first<{ value: string }>('SELECT value FROM about WHERE key = ?', key)?.value ?? null;
  const setAbout = (key: string, value: string | number) =>
    void sql.exec('INSERT OR REPLACE INTO about (key, value) VALUES (?, ?)', key, String(value));
  const head = () => Number(about('head') ?? 0);

  /** Counts what is written today and how much is kept. */
  function count(rows: number, bytes: number) {
    const today = String(Math.floor(now() / day));
    const written = (about('day') === today ? Number(about('rows')) : 0) + rows;
    if (written > allowed.rowsPerDay) throw new SyncError('slow_down');
    const kept = Number(about('bytes') ?? 0) + bytes;
    if (bytes > 0 && kept > allowed.room) throw new SyncError('full');
    setAbout('day', today);
    setAbout('rows', written);
    setAbout('bytes', Math.max(0, kept));
  }

  const pictureSize = (name: string) =>
    first<{ size: number | null }>('SELECT sum(length(box)) AS size FROM pictures WHERE name = ?', name)
      ?.size ?? 0;

  return {
    exists,

    /** `key` is a mark of what opens it. Starting the same one twice is fine, as when an answer got lost. */
    start(key: string): void {
      if (exists()) {
        if (about('key') !== key) throw new SyncError('no_access');
        return;
      }
      sql.exec('CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID');
      sql.exec(
        'CREATE TABLE records (name TEXT PRIMARY KEY, seq INTEGER NOT NULL, box TEXT NOT NULL) WITHOUT ROWID',
      );
      sql.exec('CREATE UNIQUE INDEX records_by_seq ON records (seq)');
      sql.exec(
        'CREATE TABLE pictures (name TEXT NOT NULL, piece INTEGER NOT NULL, box TEXT NOT NULL, PRIMARY KEY (name, piece)) WITHOUT ROWID',
      );
      setAbout('key', key);
    },

    open(key: string): void {
      if (!exists()) throw new SyncError('not_found');
      if (about('key') !== key) throw new SyncError('no_access');
    },

    /** Everything after this number, oldest first. `more` says that there is another page. */
    since(seq: number) {
      const rows: [name: string, seq: number, box: string][] = [];
      let size = 0;
      let more = false;
      const found = sql.exec<{ name: string; seq: number; size: number }>(
        'SELECT name, seq, length(box) AS size FROM records WHERE seq > ? ORDER BY seq LIMIT ?',
        seq,
        allowed.records + 1,
      );
      for (const row of [...found]) {
        size += row.size;
        if (rows.length === allowed.records || (rows.length > 0 && size > allowed.answer)) {
          more = true;
          break;
        }
        rows.push([
          row.name,
          row.seq,
          first<{ box: string }>('SELECT box FROM records WHERE name = ?', row.name)!.box,
        ]);
      }
      return { rows, head: head(), more };
    },

    /**
     * Saves the changes that were made to the newest version, and names the ones that weren't.
     * `before` is the number of the last change before these, so a device knows whether it missed any.
     */
    save(changes: Change[]) {
      if (!Array.isArray(changes) || changes.length > allowed.records) throw new SyncError('bad_request');
      if (!changes.every(({ name, base, box }) => isName(name) && Number.isInteger(base) && isBox(box))) {
        throw new SyncError('bad_request');
      }
      if (changes.some(({ box }) => box.length > allowed.box)) throw new SyncError('too_large');
      const before = head();
      const stale: string[] = [];
      const good: Change[] = [];
      let bytes = 0;
      for (const change of changes) {
        const old = first<{ seq: number; size: number }>(
          'SELECT seq, length(box) AS size FROM records WHERE name = ?',
          change.name,
        );
        if ((old?.seq ?? 0) !== change.base) stale.push(change.name);
        else {
          good.push(change);
          bytes += change.box.length - (old?.size ?? 0);
        }
      }
      // A record is in its table and in the list by number.
      if (good.length) count(good.length * 2, bytes);
      let next = before;
      const saved = good.map(({ name, box }): [string, number] => {
        sql.exec('INSERT OR REPLACE INTO records (name, seq, box) VALUES (?, ?, ?)', name, ++next, box);
        return [name, next];
      });
      if (good.length) setAbout('head', next);
      return { saved, stale, before };
    },

    putPicture(name: string, box: string): void {
      if (!isName(name) || !isBox(box)) throw new SyncError('bad_request');
      if (box.length > allowed.picture) throw new SyncError('too_large');
      const old = pictureSize(name);
      // It never changes, so one that is there is the same one.
      if (old === box.length) return;
      const pieces = Math.ceil(box.length / allowed.piece);
      count(pieces, box.length - old);
      sql.exec('DELETE FROM pictures WHERE name = ?', name);
      for (let at = 0; at < pieces; at++) {
        sql.exec(
          'INSERT INTO pictures (name, piece, box) VALUES (?, ?, ?)',
          name,
          at,
          box.slice(at * allowed.piece, (at + 1) * allowed.piece),
        );
      }
    },

    picture(name: string): string {
      const pieces = [
        ...sql.exec<{ box: string }>('SELECT box FROM pictures WHERE name = ? ORDER BY piece', name),
      ];
      if (pieces.length === 0) throw new SyncError('not_found');
      return pieces.map(({ box }) => box).join('');
    },

    dropPicture(name: string): void {
      const old = pictureSize(name);
      if (old === 0) return;
      count(1, -old);
      sql.exec('DELETE FROM pictures WHERE name = ?', name);
    },
  };
}

export type SyncedJournal = ReturnType<typeof createJournal>;
