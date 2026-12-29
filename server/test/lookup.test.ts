import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LookupError, type Problem } from '../src/format.ts';
import { Lookup, type Keys, type Store } from '../src/lookup.ts';
import { sampleFetch } from '../src/sample.ts';

const day = 24 * 3_600_000;

function memoryStore(): Store {
  const rows = new Map<string, { value: string; expiresAt: number }>();
  return {
    get(key, now) {
      const row = rows.get(key);
      return row && row.expiresAt > now ? row.value : null;
    },
    set: (key, value, expiresAt) => void rows.set(key, { value, expiresAt }),
    remove: (key) => void rows.delete(key),
  };
}

/** A lookup with a clock we control and a record of every request it sends. */
function setUp(answer: typeof fetch = sampleFetch, keys: Keys | null = { id: 'an-id', secret: 'a-secret' }) {
  const clock = { now: Date.UTC(2027, 0, 1) };
  const sent: { address: string; init?: RequestInit; at: number }[] = [];
  const lookup = new Lookup({
    store: memoryStore(),
    keys,
    now: () => clock.now,
    wait: async (ms) => void (clock.now += ms),
    fetch: async (input, init) => {
      sent.push({ address: String(input), init, at: clock.now });
      return answer(input, init);
    },
  });
  const toIgdb = () => sent.filter(({ address }) => address.includes('api.igdb.com'));
  const signIns = () => sent.filter(({ address }) => address.includes('id.twitch.tv'));
  return { lookup, clock, sent, toIgdb, signIns };
}

const refusedAs = (problem: Problem) => (error: unknown) =>
  error instanceof LookupError && error.problem === problem;

test('a search finds games and leaves out add-ons', async () => {
  const { lookup } = setUp();
  const { results, source } = await lookup.search('lantern keep');
  assert.deepEqual(
    results.map(({ id }) => id),
    ['igdb:1', 'igdb:3', 'igdb:2', 'igdb:5'],
  );
  assert.equal(source.name, 'IGDB.com');
});

test('a game is found by its title in another region, also with the region typed', async () => {
  const { lookup } = setUp();
  for (const text of ['port nine ii', 'Port Nine II (Japan)']) {
    const { results } = await lookup.search(text);
    assert.deepEqual(
      results.map(({ id, title, year }) => [id, title, year]),
      [
        ['igdb:6@japan', 'Port Nine II', 2021],
        ['igdb:6', 'Harbor Nine', 2021],
      ],
    );
  }
});

test('a loose match does not hide the game when a region was typed', async () => {
  // IGDB's search finds something for "King's Field 2 JP", but not the game with that title in Japan.
  const { lookup } = setUp(async (input, init) =>
    String(init?.body).startsWith('search "port nine ii jp"')
      ? Response.json([{ id: 2, name: 'Lantern Keep II: The Long Stair' }])
      : sampleFetch(input, init),
  );
  const { results } = await lookup.search('port nine ii jp');
  assert.deepEqual(
    results.map(({ title }) => title),
    ['Port Nine II', 'Harbor Nine'],
  );
});

test('the same search is answered from memory for a day', async () => {
  const { lookup, clock, toIgdb } = setUp();
  await lookup.search('Lantern Keep');
  const first = toIgdb().length;
  await lookup.search('  lantern   KEEP ');
  assert.equal(toIgdb().length, first);
  clock.now += day;
  await lookup.search('Lantern Keep');
  assert.equal(toIgdb().length, first * 2);
});

test('no match is an empty list, and is remembered too', async () => {
  const { lookup, toIgdb } = setUp();
  assert.deepEqual((await lookup.search('zzz')).results, []);
  const first = toIgdb().length;
  await lookup.search('zzz');
  assert.equal(toIgdb().length, first);
});

test('two identical searches at once share one trip and one sign-in', async () => {
  const { lookup, toIgdb, signIns } = setUp();
  await Promise.all([lookup.search('harbor'), lookup.search('harbor')]);
  assert.equal(toIgdb().length, 2);
  await Promise.all([lookup.search('lantern'), lookup.search('nine')]);
  assert.equal(signIns().length, 1);
});

test('requests to IGDB stay under 4 a second', async () => {
  const { lookup, toIgdb } = setUp();
  for (const text of ['harbor', 'nine', 'lantern', 'keep', 'stair']) await lookup.search(text);
  const times = toIgdb().map(({ at }) => at);
  for (let i = 4; i < times.length; i++) assert.ok(times[i]! - times[i - 4]! >= 1000);
});

test('a long queue is refused instead of kept waiting', async () => {
  const { lookup } = setUp(async (input, init) =>
    String(input).includes('igdb') ? new Promise<Response>(() => {}) : sampleFetch(input, init),
  );
  await lookup.checkKeys();
  for (let i = 0; i < 8; i++) void lookup.search(`game ${i}`);
  await new Promise((resolve) => setTimeout(resolve, 10));
  await assert.rejects(lookup.search('one more'), refusedAs('busy'));
});

test('empty, symbol-only and huge searches never reach IGDB', async () => {
  const { lookup, sent } = setUp();
  for (const text of ['', '  ', '"";', 'a'.repeat(201)]) {
    await assert.rejects(lookup.search(text), refusedAs('bad_search'));
  }
  assert.equal(sent.length, 0);
});

test('without keys it says so', async () => {
  const { lookup, sent } = setUp(sampleFetch, null);
  await assert.rejects(lookup.search('lantern'), refusedAs('not_ready'));
  assert.equal(sent.length, 0);
});

test('wrong keys say so', async () => {
  const { lookup } = setUp(async () => new Response('', { status: 403 }));
  await assert.rejects(lookup.checkKeys(), refusedAs('not_ready'));
});

test('the secret goes only to Twitch, and never in an address', async () => {
  const { lookup, sent } = setUp();
  await lookup.search('lantern');
  for (const { address, init } of sent) {
    assert.ok(!address.includes('a-secret'));
    const everything = `${init?.body} ${JSON.stringify(init?.headers)}`;
    assert.equal(everything.includes('a-secret'), address.startsWith('https://id.twitch.tv/'));
  }
});

test('a cancelled sign-in is renewed once', async () => {
  let refusals = 0;
  const { lookup, signIns } = setUp(async (input, init) =>
    String(input).includes('igdb') && refusals++ === 0
      ? new Response('', { status: 401 })
      : sampleFetch(input, init),
  );
  assert.equal((await lookup.search('harbor')).results.length, 1);
  assert.equal(signIns().length, 2);
});

test('failures are reported and not remembered', async () => {
  let status = 500;
  const { lookup } = setUp(async (input, init) => {
    if (!String(input).includes('igdb') || status === 200) return sampleFetch(input, init);
    if (status === 0) throw new Error('offline');
    return new Response('', { status });
  });
  await assert.rejects(lookup.search('harbor'), refusedAs('unavailable'));
  status = 429;
  await assert.rejects(lookup.search('harbor'), refusedAs('busy'));
  status = 0;
  await assert.rejects(lookup.search('harbor'), refusedAs('unavailable'));
  status = 200;
  assert.equal((await lookup.search('harbor')).results.length, 1);
});

test('one address gets 30 requests a minute, and others are not affected', () => {
  const { lookup, clock } = setUp();
  for (let i = 0; i < 30; i++) lookup.countVisit('203.0.113.1');
  assert.throws(() => lookup.countVisit('203.0.113.1'), refusedAs('slow_down'));
  lookup.countVisit('203.0.113.2');
  clock.now += 60_000;
  lookup.countVisit('203.0.113.1');
});
