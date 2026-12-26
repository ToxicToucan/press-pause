import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { Lookup } from '../src/lookup.ts';
import { sampleFetch } from '../src/sample.ts';
import { createStore } from '../src/store.ts';

const hour = 3_600_000;
const day = 24 * hour;
const start = Date.UTC(2027, 0, 1);

/** Real SQLite, and one alarm at a time that is gone while it rings, as on Cloudflare. */
function setUp() {
  const db = new DatabaseSync(':memory:');
  const clock = { now: start, alarm: null as number | null, set: 0 };
  const sql = {
    exec: <Row>(query: string, ...values: (string | number)[]) => db.prepare(query).all(...values) as Row[],
  };
  const open = () =>
    createStore(sql, {
      getAlarm: async () => clock.alarm,
      setAlarm: async (at) => {
        clock.alarm = at;
        clock.set++;
      },
    });
  const keys = () =>
    sql.exec<{ key: string }>('SELECT key FROM saved ORDER BY key').map(({ key }) => key);
  /** Nobody asks anything until then. */
  const quietUntil = async (saved: ReturnType<typeof open>, until: number) => {
    while (clock.alarm !== null && clock.alarm <= until) {
      clock.now = clock.alarm;
      clock.alarm = null;
      await saved.cleanUp(clock.now);
    }
    clock.now = until;
  };
  return { clock, open, keys, quietUntil, db };
}

test('saved searches go by themselves, also ones without a match', async () => {
  const { clock, open, keys, quietUntil } = setUp();
  const saved = open();
  const lookup = new Lookup({
    store: saved.store,
    keys: { id: 'an-id', secret: 'a-secret' },
    now: () => clock.now,
    wait: async (ms) => void (clock.now += ms),
    fetch: sampleFetch,
  });
  await lookup.search('Lantern Keep');
  await lookup.search('zzz');
  await saved.plan(clock.now);
  assert.deepEqual(keys(), ['search6:lantern keep', 'search6:zzz', 'token']);

  await quietUntil(saved, start + day - 1);
  assert.equal(keys().length, 3);
  await quietUntil(saved, start + day + hour + 10_000);
  assert.deepEqual(keys(), ['token']);
  // With nothing left to clean up it stops waking up.
  assert.equal(clock.alarm, null);
});

test('a round leaves searches that can still be used and the sign-in, and comes back for the rest', async () => {
  const { clock, open, keys, quietUntil } = setUp();
  const saved = open();
  saved.store.set('token', 'secret', start + hour);
  saved.store.set('search6:first', '{}', start + day);
  await saved.plan(clock.now);
  for (let minute = 10; minute <= 50; minute += 10) {
    clock.now = start + minute * 60_000;
    saved.store.set(`search6:after ${minute}`, '{}', clock.now + day);
    await saved.plan(clock.now);
  }
  // One alarm does for all of them.
  assert.equal(clock.set, 1);

  await quietUntil(saved, start + day);
  assert.equal(keys().includes('search6:first'), false);
  assert.equal(keys().length, 6);
  assert.equal(saved.store.get('search6:after 10', clock.now), '{}');
  await quietUntil(saved, start + day + hour);
  assert.deepEqual(keys(), ['token']);
  assert.equal(saved.store.get('token', clock.now), null);
});

test('searches saved before there were alarms are cleaned up after the next visit', async () => {
  const { clock, open, keys, quietUntil } = setUp();
  open().store.set('search6:old', '{}', start - day);
  // A new version starts with the same storage.
  const saved = open();
  await saved.plan(clock.now);
  assert.equal(clock.alarm, start);
  await quietUntil(saved, start);
  assert.deepEqual(keys(), []);
  await saved.plan(clock.now);
  assert.equal(clock.alarm, null);
});
