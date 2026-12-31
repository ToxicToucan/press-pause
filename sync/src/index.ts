/** The sync server. docs/SYNC.md says how it works and how to set it up. */

import { answer, refuse } from './answer.ts';

type Env = {
  JOURNALS: DurableObjectNamespace;
  /** Whoever has this word can start a journal here. Without it nobody can. */
  INVITE?: string;
};

/**
 * The Windows app and the browser preview ask from a page. Any page may, because the token is only in
 * the app and never in a cookie.
 */
const pageHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Journal, X-Invite',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: pageHeaders });
    const { pathname } = new URL(request.url);
    if (pathname === '/') return new Response('Press Pause sync is ready.');
    const id = request.headers.get('X-Journal') ?? '';
    const known = /^\/v1\/journal(\/|$)/.test(pathname) && /^[\w-]{22}$/.test(id);
    // Each journal has an object of its own, so a busy one never holds up another.
    const found = known
      ? await env.JOURNALS.get(env.JOURNALS.idFromName(id)).fetch(request)
      : refuse('not_found');
    return new Response(found.body, {
      status: found.status,
      headers: { ...Object.fromEntries(found.headers), ...pageHeaders, 'Cache-Control': 'no-store' },
    });
  },
} satisfies ExportedHandler<Env>;

/** One journal. Cloudflare keeps one of these objects for each, with its own storage. */
export class JournalObject {
  private readonly storage: DurableObjectStorage;
  private readonly invite: string | undefined;

  constructor(state: DurableObjectState, env: Env) {
    this.storage = state.storage;
    this.invite = env.INVITE;
  }

  fetch(request: Request): Promise<Response> {
    return answer(request, this.storage, this.invite);
  }
}
