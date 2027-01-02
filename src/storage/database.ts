/**
 * The one door to SQLite. Nothing else in the app runs SQL without going through `Database`. `read`
 * answers questions. `transaction` is for every write: either all of it is saved or none of it.
 */

export type SqlValue = string | number | null;
/** What can be put in. Only a large backup has bytes, for the pages of a PDF. */
export type SqlParam = SqlValue | Uint8Array;

/** The few SQLite calls we need. The phone and the tests each provide one. */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params: SqlParam[]): Promise<void>;
  all<Row>(sql: string, params: SqlValue[]): Promise<Row[]>;
  close(): Promise<void>;
}

export interface Sql {
  exec(sql: string): Promise<void>;
  run(sql: string, ...params: SqlParam[]): Promise<void>;
  all<Row>(sql: string, ...params: SqlValue[]): Promise<Row[]>;
  first<Row>(sql: string, ...params: SqlValue[]): Promise<Row | null>;
}

/**
 * The four things the storage can ask of the database. Whether an iPhone, a browser or a test is behind it
 * makes no difference from here on.
 */
function sqlFor(driver: SqlDriver): Sql {
  return {
    exec: (sql) => driver.exec(sql),
    run: (sql, ...params) => driver.run(sql, params),
    all: <Row>(sql: string, ...params: SqlValue[]) => driver.all<Row>(sql, params),
    first: async <Row>(sql: string, ...params: SqlValue[]) => (await driver.all<Row>(sql, params))[0] ?? null,
  };
}

/**
 * One connection with a queue in front of it. Expo's own async transaction lets
 * unrelated queries slip inside it, so a rollback could take someone else's
 * write with it. Here nothing else runs until a transaction finishes.
 */
export class Database {
  private readonly sql: Sql;
  private queue: Promise<unknown> = Promise.resolve();
  /** Goes up with each transaction, also the quiet ones. */
  edition = 0;
  private readonly listeners = new Set<() => void>();
  /** How many `together` are going on, and whether something was saved meanwhile. */
  private holds = 0;
  private isWaiting = false;

  constructor(private readonly driver: SqlDriver) {
    this.sql = sqlFor(driver);
  }

  /** For questions. It waits for its turn behind what was asked before. */
  read<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
    return this.enqueue(() => work(this.sql));
  }

  /** For PRAGMAs, which SQLite ignores or refuses inside a transaction. */
  configure(sql: string): Promise<void> {
    return this.enqueue(() => this.sql.exec(sql));
  }

  /**
   * Trip of a note, stop 5 of 7: the save.
   *
   * Every write goes through here. All of `work` is saved, or none of it.
   * Use only the `sql` passed in: calling the database again from inside
   * `work` would wait for itself forever.
   */
  async transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
    const result = await this.quietTransaction(work);
    // Every open page listens and reads again what it shows. See src/state/journal-query.ts.
    this.tell();
    return result;
  }

  /**
   * Many saves in a row that the pages hear of once, at the end. Each is still saved by itself. For
   * putting the sample game together: reading every page again after each of its notes took seconds.
   */
  async together<T>(work: () => Promise<T>): Promise<T> {
    this.holds++;
    try {
      return await work();
    } finally {
      this.holds--;
      if (this.holds === 0 && this.isWaiting) this.tell();
    }
  }

  /** A transaction that tells no one, for data no screen lists. */
  quietTransaction<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
    return this.enqueue(() => this.inTransaction(work));
  }

  /**
   * A transaction in which records may point at nothing for a while, for putting two journals together.
   * SQLite only lets that be switched outside a transaction, so nothing else may run in between.
   * `isLoud` says whether anything on the screen can have changed.
   */
  async rebuild<T>(work: (sql: Sql) => Promise<T>, isLoud: (result: T) => boolean): Promise<T> {
    const result = await this.enqueue(async () => {
      await this.driver.exec('PRAGMA foreign_keys = OFF');
      try {
        return await this.inTransaction(work);
      } finally {
        await this.driver.exec('PRAGMA foreign_keys = ON');
      }
    });
    if (isLoud(result)) this.tell();
    return result;
  }

  /** Called after each successful transaction. Returns an unsubscribe function. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  close(): Promise<void> {
    return this.enqueue(() => this.driver.close());
  }

  private tell(): void {
    this.isWaiting = this.holds > 0;
    if (!this.isWaiting) this.listeners.forEach((listener) => listener());
  }

  /** All of `work`, or nothing. */
  private async inTransaction<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
    await this.driver.exec('BEGIN IMMEDIATE');
    try {
      const value = await work(this.sql);
      await this.driver.exec('COMMIT');
      this.edition++;
      return value;
    } catch (error) {
      // SQLite may already have rolled back, for example on a full disk.
      // The first error is the one worth reporting.
      await this.driver.exec('ROLLBACK').catch(() => undefined);
      throw error;
    }
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
