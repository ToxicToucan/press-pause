/**
 * Looking a game up: saved answers first, then IGDB, never faster than IGDB allows. What it asks and how the
 * answers are put in order is in `igdb.ts`.
 */
import { LookupError, type SearchAnswer } from './format.ts';
import {
  cleanSearch,
  detailsQuery,
  hasOtherScript,
  hasTitle,
  looseTitlesQuery,
  otherTitlesQuery,
  rankMatches,
  searchQuery,
  splitRegion,
  toResults,
  type IgdbGame,
  type IgdbMatch,
} from './igdb.ts';

/** Keeps text until a time. The Durable Object does this in SQLite, and tests do it in memory. */
export type Store = {
  get(key: string, now: number): string | null;
  set(key: string, value: string, expiresAt: number): void;
  remove(key: string): void;
};

export type Keys = { id: string; secret: string };

export type LookupOptions = {
  store: Store;
  keys: Keys | null;
  fetch?: typeof fetch;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

const hour = 3_600_000;
/** Twitch's general terms limit some stored data to 24 hours. Check the partner terms before raising it. */
const keepAnswers = 24 * hour;
const maxTyped = 200;

/** IGDB allows 4 requests a second and 8 at once for everyone together. This stays just under. */
const spacing = 260;
const maxOpen = 8;
const longestQueue = 5_000;
const timeout = 8_000;

const searchesPerMinute = 30;

export const tokenKey = 'token';

/**
 * Looks games up. Everything that must hold for the whole service is here: the answer that is saved for a
 * day, the line in front of IGDB, which allows only so many questions a second, and the limit for each
 * visitor.
 */
export class Lookup {
  private readonly store: Store;
  private readonly keys: Keys | null;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<void>;
  private nextStart = 0;
  private open = 0;
  private readonly running = new Map<string, Promise<SearchAnswer>>();
  private signingIn: Promise<string> | null = null;
  private minute = 0;
  private readonly visits = new Map<string, number>();

  constructor(options: LookupOptions) {
    this.store = options.store;
    this.keys = options.keys;
    this.fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? Date.now;
    this.wait = options.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  /** Counts requests in memory for the current minute only. Addresses are never saved. */
  countVisit(address: string): void {
    const minute = Math.floor(this.now() / 60_000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.visits.clear();
    }
    const count = (this.visits.get(address) ?? 0) + 1;
    this.visits.set(address, count);
    if (count > searchesPerMinute) throw new LookupError('slow_down');
  }

  /** Signs in if needed, so a missing or mistyped key shows up before anyone searches. */
  async checkKeys(): Promise<void> {
    await this.token();
  }

  /** The answer for what was typed: a saved one, or a new one from IGDB. */
  async search(typed: string): Promise<SearchAnswer> {
    const text = cleanSearch(typed);
    if (!/[\p{L}\p{N}]/u.test(text) || text.length > maxTyped) throw new LookupError('bad_search');
    // Raise the number when the ranking or the details change, so saved answers don't hide it for a day.
    const key = `search8:${text.toLowerCase()}`;
    const saved = this.store.get(key, this.now());
    if (saved) return JSON.parse(saved);

    // Two people searching for the same new game at once share one trip to IGDB.
    const running = this.running.get(key);
    if (running) return running;
    const search = this.askIgdb(text)
      .then((answer) => {
        this.store.set(key, JSON.stringify(answer), this.now() + keepAnswers);
        return answer;
      })
      .finally(() => this.running.delete(key));
    this.running.set(key, search);
    return search;
  }

  private async askIgdb(text: string, region: string | null = null): Promise<SearchAnswer> {
    let matches = await this.games<IgdbMatch>(searchQuery(text));
    if (hasOtherScript(text) || !hasTitle(text, matches)) {
      matches = [...matches, ...(await this.games<IgdbMatch>(otherTitlesQuery(text)))];
    }
    const loose = hasOtherScript(text) ? looseTitlesQuery(text) : null;
    if (loose) {
      const others = await this.games<IgdbMatch>(loose);
      matches = [...matches, ...others.filter((match) => hasTitle(text, [match]))];
    }
    const split = splitRegion(text);
    if (split.region && !region && !hasTitle(text, matches)) return this.askIgdb(split.title, split.region);
    const ids = rankMatches(text, matches);
    const details = ids.length ? await this.games<IgdbGame>(detailsQuery(ids)) : [];
    return {
      // Only the details have every game's other titles, so they decide the order.
      results: toResults(text, region, details),
      source: { name: 'IGDB.com', url: 'https://www.igdb.com' },
    };
  }

  private async games<Row>(query: string): Promise<Row[]> {
    let response = await this.sendQuery(query);
    if (response.status === 401) {
      // Twitch can cancel a sign-in early. Get a new one and try once more.
      this.store.remove(tokenKey);
      response = await this.sendQuery(query);
    }
    if (response.status === 429) throw new LookupError('busy');
    if (!response.ok) throw new LookupError('unavailable');
    const rows = await response.json().catch(() => null);
    if (!Array.isArray(rows)) throw new LookupError('unavailable');
    return rows;
  }

  private async sendQuery(query: string): Promise<Response> {
    const token = await this.token();
    await this.takeTurn();
    this.open++;
    try {
      return await this.request('https://api.igdb.com/v4/games', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Client-ID': this.keys!.id,
          Authorization: `Bearer ${token}`,
        },
        body: query,
      });
    } finally {
      this.open--;
    }
  }

  private async takeTurn(): Promise<void> {
    const now = this.now();
    const start = Math.max(now, this.nextStart);
    if (start - now > longestQueue || this.open >= maxOpen) throw new LookupError('busy');
    this.nextStart = start + spacing;
    if (start > now) await this.wait(start - now);
  }

  private async token(): Promise<string> {
    if (!this.keys) throw new LookupError('not_ready');
    const saved = this.store.get(tokenKey, this.now());
    if (saved) return saved;
    this.signingIn ??= this.signIn(this.keys).finally(() => (this.signingIn = null));
    return this.signingIn;
  }

  private async signIn(keys: Keys): Promise<string> {
    const response = await this.request('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: keys.id,
        client_secret: keys.secret,
        grant_type: 'client_credentials',
      }),
    });
    // Twitch answers 400 or 403 when a key is wrong.
    if (response.status >= 400 && response.status < 500) throw new LookupError('not_ready');
    if (!response.ok) throw new LookupError('unavailable');
    const { access_token: token, expires_in: seconds } = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.store.set(tokenKey, token, this.now() + seconds * 1000 - hour);
    return token;
  }

  private async request(address: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetch(address, { ...init, signal: AbortSignal.timeout(timeout) });
    } catch {
      throw new LookupError('unavailable');
    }
  }
}
