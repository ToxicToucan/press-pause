import { LookupError, problems, type Problem } from './format.ts';
import { Lookup, type Store } from './lookup.ts';
import { sampleFetch } from './sample.ts';

type Env = {
  LOOKUP: DurableObjectNamespace;
  IGDB_CLIENT_ID?: string;
  IGDB_CLIENT_SECRET?: string;
  /** Answers with made-up games. Only `npm run sample` sets it. */
  SAMPLE_DATA?: string;
};

/** The browser preview runs on localhost. The iPhone app doesn't need this. */
function browserHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  return /^http:\/\/localhost(:\d+)?$/.test(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
}

const refuse = (problem: Problem) => Response.json({ error: problem }, { status: problems[problem] });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const known = request.method === 'GET' && (pathname === '/' || pathname === '/v1/games');
    // One object for everyone, because IGDB's limit is shared by everyone.
    const answer = known
      ? await env.LOOKUP.get(env.LOOKUP.idFromName('all')).fetch(request).catch(() => refuse('unavailable'))
      : refuse('not_found');
    return new Response(answer.body, {
      status: answer.status,
      headers: { ...Object.fromEntries(answer.headers), ...browserHeaders(request) },
    });
  },
} satisfies ExportedHandler<Env>;

export class LookupObject {
  private readonly lookup: Lookup;

  constructor(state: DurableObjectState, env: Env) {
    const id = env.IGDB_CLIENT_ID?.trim();
    const secret = env.IGDB_CLIENT_SECRET?.trim();
    const sample = env.SAMPLE_DATA === '1';
    this.lookup = new Lookup({
      store: sqliteStore(state.storage.sql),
      keys: sample ? { id: 'sample', secret: 'sample' } : id && secret ? { id, secret } : null,
      fetch: sample ? sampleFetch : undefined,
    });
  }

  async fetch(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    try {
      this.lookup.countVisit(visitor(request));
      if (pathname === '/') return await this.status();
      return Response.json(await this.lookup.search(searchParams.get('q') ?? ''));
    } catch (error) {
      return refuse(error instanceof LookupError ? error.problem : 'unavailable');
    }
  }

  /** The page Mitch opens to see whether the keys work. */
  private async status(): Promise<Response> {
    try {
      await this.lookup.checkKeys();
      return new Response('Press Pause game lookup is ready.');
    } catch (error) {
      if (!(error instanceof LookupError)) throw error;
      return new Response(
        error.problem === 'not_ready'
          ? 'Press Pause game lookup is running, but its Twitch keys are missing or wrong.'
          : 'Press Pause game lookup is running, but Twitch did not answer. Try again in a minute.',
        { status: problems[error.problem] },
      );
    }
  }
}

/** One home usually shares the first half of an IPv6 address, so that half counts as one visitor. */
function visitor(request: Request): string {
  const address = request.headers.get('CF-Connecting-IP') ?? '';
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
}

function sqliteStore(sql: SqlStorage): Store {
  sql.exec('CREATE TABLE IF NOT EXISTS saved (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS saved_by_expiry ON saved (expires_at)');
  return {
    get(key, now) {
      const [row] = sql.exec<{ value: string }>('SELECT value FROM saved WHERE key = ? AND expires_at > ?', key, now);
      return row?.value ?? null;
    },
    set(key, value, expiresAt) {
      sql.exec('DELETE FROM saved WHERE expires_at <= ?', Date.now());
      sql.exec('INSERT OR REPLACE INTO saved (key, value, expires_at) VALUES (?, ?, ?)', key, value, expiresAt);
    },
    remove(key) {
      sql.exec('DELETE FROM saved WHERE key = ?', key);
    },
  };
}
