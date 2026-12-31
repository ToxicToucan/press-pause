/** Which address does what, apart from Cloudflare, so that the app's tests can ask it too. */

import { createJournal, problems, SyncError, type Problem, type SyncedJournal } from './journal.ts';

export const refuse = (problem: Problem) => Response.json({ error: problem }, { status: problems[problem] });

/** The server keeps only this mark of what opens a journal, never the thing itself. */
async function markOf(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const largest = 12_000_000;

/** Its size is known before it is read. */
async function read(request: Request): Promise<string> {
  if (Number(request.headers.get('Content-Length') ?? 0) > largest) throw new SyncError('too_large');
  const text = await request.text();
  if (text.length > largest) throw new SyncError('too_large');
  return text;
}

type Storage = {
  sql: Parameters<typeof createJournal>[0];
  transactionSync<T>(work: () => T): T;
  deleteAll(): Promise<void>;
};

/**
 * Who may start a journal is asked in one place. For now that is whoever has the word Mitch set.
 * Later it is an account that pays for sync, and nothing else here has to change.
 */
async function mayStart(request: Request, invite: string | undefined): Promise<boolean> {
  const word = invite?.trim();
  // The app sends it the way addresses are written, because a header only takes plain letters.
  const said = request.headers.get('X-Invite') ?? '';
  return Boolean(word) && (await markOf(said)) === (await markOf(encodeURIComponent(word!)));
}

/** Turns a request into the right question for the journal, and its answer or problem into a response. */
export async function answer(
  request: Request,
  storage: Storage,
  invite: string | undefined,
): Promise<Response> {
  const journal: SyncedJournal = createJournal(storage.sql);
  const { pathname, searchParams } = new URL(request.url);
  const [, , , kind, name] = pathname.split('/');
  const method = request.method;
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
    if (!/^[\w-]{43}$/.test(token)) throw new SyncError('no_access');
    const key = await markOf(token);

    if (method === 'PUT' && !kind) {
      if (!journal.exists() && !(await mayStart(request, invite))) throw new SyncError('no_access');
      storage.transactionSync(() => journal.start(key));
      return new Response(null, { status: 204 });
    }
    journal.open(key);
    if (method === 'DELETE' && !kind) {
      await storage.deleteAll();
      return new Response(null, { status: 204 });
    }
    if (kind === 'records' && !name && method === 'GET') {
      const since = Number(searchParams.get('since') ?? 0);
      if (!Number.isInteger(since) || since < 0) throw new SyncError('bad_request');
      return Response.json(journal.since(since));
    }
    if (kind === 'records' && !name && method === 'POST') {
      const body = JSON.parse(await read(request)) as { records: never };
      return Response.json(storage.transactionSync(() => journal.save(body.records)));
    }
    if (kind === 'pictures' && name) {
      if (method === 'GET') return new Response(journal.picture(name));
      if (method === 'PUT') {
        const box = await read(request);
        storage.transactionSync(() => journal.putPicture(name, box));
        return new Response(null, { status: 204 });
      }
      if (method === 'DELETE') {
        storage.transactionSync(() => journal.dropPicture(name));
        return new Response(null, { status: 204 });
      }
    }
    throw new SyncError('not_found');
  } catch (error) {
    if (error instanceof SyncError) return refuse(error.problem);
    if (error instanceof SyntaxError) return refuse('bad_request');
    throw error;
  }
}
