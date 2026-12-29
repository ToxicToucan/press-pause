import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { answer } from '../src/answer.ts';
import { createJournal, limits, type Sql } from '../src/journal.ts';

const name = (sign: string) => sign.repeat(22);
const [one, two] = [name('a'), name('b')];

function openSql() {
  const db = new DatabaseSync(':memory:');
  const sql = {
    exec: (query: string, ...values: (string | number)[]) => db.prepare(query).all(...values),
  } as unknown as Sql;
  return { db, sql };
}

test('a change to an older version is refused and named, and the rest is saved', () => {
  const journal = createJournal(openSql().sql);
  journal.start('key');
  assert.deepEqual(journal.save([{ name: one, base: 0, box: 'AA' }]), {
    saved: [[one, 1]],
    stale: [],
    before: 0,
  });
  const next = journal.save([
    { name: one, base: 0, box: 'BB' },
    { name: two, base: 0, box: 'CC' },
  ]);
  assert.deepEqual(next, { saved: [[two, 2]], stale: [one], before: 1 });
  assert.deepEqual(journal.since(0).rows, [
    [one, 1, 'AA'],
    [two, 2, 'CC'],
  ]);
  journal.save([{ name: one, base: 1, box: 'BB' }]);
  assert.deepEqual(journal.since(2), { rows: [[one, 3, 'BB']], head: 3, more: false });
});

test('a long answer comes in pages', () => {
  const journal = createJournal(openSql().sql, { ...limits, records: 2 });
  journal.start('key');
  journal.save([
    { name: one, base: 0, box: 'AA' },
    { name: two, base: 0, box: 'AA' },
  ]);
  journal.save([{ name: name('c'), base: 0, box: 'AA' }]);
  const page = journal.since(0);
  assert.equal(page.rows.length, 2);
  assert.equal(page.more, true);
  assert.equal(journal.since(page.rows[1]![1]).rows.length, 1);
});

test('one journal can neither fill the server nor use up the day', () => {
  let time = 0;
  const journal = createJournal(openSql().sql, { ...limits, rowsPerDay: 4, room: 10 }, () => time);
  journal.start('key');
  journal.save([{ name: one, base: 0, box: 'AAAAAAAA' }]);
  assert.throws(() => journal.save([{ name: two, base: 0, box: 'AAAA' }]), { problem: 'full' });
  journal.save([{ name: one, base: 1, box: 'AA' }]);
  assert.throws(() => journal.save([{ name: two, base: 0, box: 'AA' }]), { problem: 'slow_down' });
  time += 24 * 3_600_000;
  assert.equal(journal.save([{ name: two, base: 0, box: 'AA' }]).saved.length, 1);
});

test('a picture larger than a row comes back whole, and gives its room back', () => {
  const journal = createJournal(openSql().sql, { ...limits, piece: 3, room: 10 });
  journal.start('key');
  journal.putPicture(one, 'ABCDEFGH');
  journal.putPicture(one, 'ABCDEFGH');
  assert.equal(journal.picture(one), 'ABCDEFGH');
  journal.dropPicture(one);
  journal.dropPicture(one);
  assert.throws(() => journal.picture(one), { problem: 'not_found' });
  journal.putPicture(two, 'ABCDEFGH');
});

test('only an invite starts a journal, only its key opens it, and a guess leaves nothing behind', async () => {
  const { db, sql } = openSql();
  const storage = {
    sql,
    transactionSync: <T>(work: () => T) => work(),
    deleteAll: async () => void db.exec('DROP TABLE about'),
  };
  const ask = (
    method: string,
    path = '',
    token = 'k'.repeat(43),
    headers = {},
    body?: string,
    invite = 'möwe',
  ) =>
    answer(
      new Request(`https://sync.test/v1/journal${path}`, {
        method,
        body,
        headers: { Authorization: `Bearer ${token}`, ...headers },
      }),
      storage,
      invite,
    ).then(({ status }) => status);
  const right = { 'X-Invite': encodeURIComponent('möwe') };
  assert.equal(await ask('GET', '/records'), 404);
  assert.equal(await ask('PUT'), 401);
  assert.equal(await ask('PUT', '', undefined, { 'X-Invite': 'guess' }), 401);
  // Before the word is set, an empty one doesn't fit either.
  assert.equal(await ask('PUT', '', undefined, { 'X-Invite': '' }, undefined, ''), 401);
  assert.equal(db.prepare('SELECT * FROM sqlite_master').all().length, 0);

  assert.equal(await ask('PUT', '', undefined, right), 204);
  assert.equal(await ask('GET', '/records'), 200);
  assert.equal(await ask('GET', '/records', 'x'.repeat(43)), 401);
  assert.equal(await ask('DELETE', '', 'x'.repeat(43)), 401);
  assert.equal(await ask('GET', '/records?since=-1'), 400);
  assert.equal(await ask('POST', '/records', undefined, {}, 'not json'), 400);
  assert.equal(await ask('GET', '/pictures/none'), 404);
  assert.equal(await ask('DELETE'), 204);
  assert.equal(await ask('GET', '/records'), 404);
});
