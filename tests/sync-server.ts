/** The real sync server, on SQLite in memory in place of Cloudflare. */
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

type Answer = (request: Request, storage: unknown, invite?: string) => Promise<Response>;

export const invite = 'let me in';

export function openSyncServer() {
  const { answer } = jest.requireActual<{ answer: Answer }>('../sync/src/answer.ts');
  // At once, like the locks in webcrypto.ts, and for the same reason.
  jest.spyOn(globalThis.crypto.subtle, 'digest').mockImplementation(async (_, bytes) => {
    const hash = createHash('sha256')
      .update(new Uint8Array(bytes as ArrayBuffer))
      .digest();
    return new Uint8Array(hash).buffer;
  });
  const journals = new Map<string, DatabaseSync>();
  const server = {
    isOnline: true,
    /** Everything it holds, to look for words that should never be there. */
    dump: () =>
      [...journals.values()].flatMap((db) =>
        ['records', 'pictures', 'about'].flatMap((table) => db.prepare(`SELECT * FROM ${table}`).all()),
      ),
    /** Runs before each request, for another device that gets in between. */
    before: null as (() => Promise<void>) | null,
    fetch: (async (address: string, init: RequestInit = {}) => {
      const between = server.before;
      server.before = null;
      await between?.();
      if (!server.isOnline) throw new TypeError('Network request failed');
      const request = new Request(address, init);
      const id = request.headers.get('X-Journal')!;
      if (!journals.has(id)) journals.set(id, new DatabaseSync(':memory:'));
      const db = journals.get(id)!;
      const storage = {
        sql: { exec: (query: string, ...values: (string | number)[]) => db.prepare(query).all(...values) },
        transactionSync<T>(work: () => T): T {
          db.exec('BEGIN');
          try {
            const value = work();
            db.exec('COMMIT');
            return value;
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
        },
        deleteAll: async () => void journals.delete(id),
      };
      return answer(request, storage, invite);
    }) as typeof fetch,
  };
  return server;
}
