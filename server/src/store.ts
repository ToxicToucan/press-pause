/** Saves answers for a while in Cloudflare's database, and cleans up those that are too old. */
import { tokenKey, type Store } from './lookup.ts';

/** The parts of a Durable Object's storage that this needs, so that tests can bring their own. */
export type Sql = {
  exec<Row extends Record<string, SqlStorageValue>>(
    query: string,
    ...values: (string | number)[]
  ): Iterable<Row>;
};
export type Clock = {
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
};

/** Searches that end close together go in one round, or each would need an alarm of its own. */
const betweenRounds = 3_600_000;

/**
 * Saved searches and the Twitch sign-in, in SQLite. A search is used for 24 hours. An alarm then takes
 * it away, also when nobody searches any more. The sign-in has its own time and is left alone.
 */
export function createStore(sql: Sql, clock: Clock) {
  sql.exec(
    'CREATE TABLE IF NOT EXISTS saved (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER NOT NULL)',
  );
  sql.exec('CREATE INDEX IF NOT EXISTS saved_by_expiry ON saved (expires_at)');

  const nextToGo = () => {
    const [row] = sql.exec<{ next: number | null }>(
      'SELECT min(expires_at) AS next FROM saved WHERE key <> ?',
      tokenKey,
    );
    return row?.next ?? null;
  };

  const store: Store = {
    get(key, now) {
      const [row] = sql.exec<{ value: string }>(
        'SELECT value FROM saved WHERE key = ? AND expires_at > ?',
        key,
        now,
      );
      return row?.value ?? null;
    },
    set(key, value, expiresAt) {
      sql.exec(
        'INSERT OR REPLACE INTO saved (key, value, expires_at) VALUES (?, ?, ?)',
        key,
        value,
        expiresAt,
      );
    },
    remove(key) {
      sql.exec('DELETE FROM saved WHERE key = ?', key);
    },
  };

  return {
    store,

    /** Makes sure an alarm is set while there is something to clean up. Also for what was saved before there were alarms. */
    async plan(now: number): Promise<void> {
      const next = nextToGo();
      if (next !== null && (await clock.getAlarm()) === null) await clock.setAlarm(Math.max(next, now));
    },

    /** What the alarm does. */
    async cleanUp(now: number): Promise<void> {
      sql.exec('DELETE FROM saved WHERE expires_at <= ? AND key <> ?', now, tokenKey);
      const next = nextToGo();
      if (next !== null) await clock.setAlarm(Math.max(next, now + betweenRounds));
    },
  };
}
