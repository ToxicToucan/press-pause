/**
 * Where every request arrives. It hands them to the one `LookupObject`, which asks `Lookup` for the answer.
 */
import { LookupError, problems, type Problem } from './format.ts';
import { Lookup } from './lookup.ts';
import { sampleFetch } from './sample.ts';
import { createStore } from './store.ts';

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
  return /^http:\/\/localhost(:\d+)?$/.test(origin)
    ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
    : {};
}

const refuse = (problem: Problem) => Response.json({ error: problem }, { status: problems[problem] });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const known = request.method === 'GET' && (pathname === '/' || pathname === '/v1/games');
    // One object for everyone, because IGDB's limit is shared by everyone.
    const answer = known
      ? await env.LOOKUP.get(env.LOOKUP.idFromName('all'))
          .fetch(request)
          .catch(() => refuse('unavailable'))
      : refuse('not_found');
    return new Response(answer.body, {
      status: answer.status,
      headers: { ...Object.fromEntries(answer.headers), ...browserHeaders(request) },
    });
  },
} satisfies ExportedHandler<Env>;

/**
 * The one place everything goes through. Cloudflare runs many copies of a worker, but only one of this
 * object. So the line in front of IGDB really is one line.
 */
export class LookupObject {
  private readonly lookup: Lookup;
  private readonly saved: ReturnType<typeof createStore>;

  constructor(state: DurableObjectState, env: Env) {
    const id = env.IGDB_CLIENT_ID?.trim();
    const secret = env.IGDB_CLIENT_SECRET?.trim();
    const sample = env.SAMPLE_DATA === '1';
    this.saved = createStore(state.storage.sql, state.storage);
    this.lookup = new Lookup({
      store: this.saved.store,
      keys: sample ? { id: 'sample', secret: 'sample' } : id && secret ? { id, secret } : null,
      fetch: sample ? sampleFetch : undefined,
    });
  }

  async fetch(request: Request): Promise<Response> {
    const answer = await this.answer(request);
    // A round that couldn't be planned is planned by the next request. The answer is fine without it.
    await this.saved.plan(Date.now()).catch(() => undefined);
    return answer;
  }

  /** Cloudflare calls this when it is time, and again if it fails. */
  async alarm(): Promise<void> {
    await this.saved.cleanUp(Date.now());
  }

  private async answer(request: Request): Promise<Response> {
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
