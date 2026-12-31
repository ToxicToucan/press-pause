/**
 * The journal's side of the sync. It finds what changed here since the last time, and takes in what
 * changed elsewhere. It knows nothing of the internet: src/state/sync does the sending.
 */

import { readDrawing, wordsOn } from '@/domain/maps/drawing';
import { isSameBody, mergeRecord, type Body, type LostWords } from '@/domain/sync/merge';

import type {
  Incoming as AnyIncoming,
  Outgoing as AnyOutgoing,
  SyncRecord as AnyRecord,
} from '@/domain/sync/remote';

import { tableOfHidden, type Table } from './backup-check';
import type { Database, Sql, SqlValue } from './database';
import { unusedPicture } from './games';
import type { RecordTools } from './record-tools';
import { dropGuards, repairJournal, packRuns, unpackRuns } from './sync-repair';
import { createKeptVersions } from './sync-kept';
import { currentRun, keyValues, parseBody, readShapes, syncTables, type Shape } from './sync-tables';

type SyncRecord = AnyRecord<Table>;
type Outgoing = AnyOutgoing<Table>;
type Incoming = AnyIncoming<Table>;

export type SyncLink = {
  /** The secret from the code, in base64. */
  secret: string;
  cursor: number;
  /**
   * 'restored' after a backup took the place of the journal, or while a device takes over what the others
   * have. Nothing travels until the player has chosen, or that is done.
   */
  paused: 'restored' | null;
  /** When both sides last said the same. */
  lastAt: string | null;
};

export type TakeInOptions = {
  /** Whether a page is open that would save older words over what came in. */
  isOpen?: (table: Table, ids: string[]) => boolean;
  /** Empties the journal first, for a device that takes over what the others have. */
  replaces?: boolean;
};

type StateKey = 'secret' | 'cursor' | 'paused' | 'lastAt';

/** SQLite takes a limited number of values at once. */
const atOnce = 400;

function* inParts<T>(list: T[]): Generator<T[]> {
  for (let at = 0; at < list.length; at += atOnce) yield list.slice(at, at + atOnce);
}

const setState = (sql: Sql, key: StateKey, value: string) =>
  sql.run('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', key, value);

/**
 * Remembers the version that this device and the server agree on. What differs from it later is what
 * changed here. `waits` is 1 for a picture that still has to come.
 */
const noteAgreed = (sql: Sql, { table, key, body }: SyncRecord, seq: number, waits = 0) =>
  sql.run(
    'INSERT OR REPLACE INTO sync_rows (record, key, body, seq, waits) VALUES (?, ?, ?, ?, ?)',
    table,
    key,
    body && JSON.stringify(body),
    seq,
    waits,
  );

/** What a new record points at in its own table has to arrive first. */
const parentColumns: Partial<Record<Table, string[]>> = {
  places: ['parent_id'],
  entries: ['parent_id', 'source_id'],
};

/**
 * Puts a place before the places inside it, because the database refuses a row that points at one that
 * isn't there yet. `below` keeps a circle from going on forever.
 */
function parentsFirst(table: Table, changes: Outgoing[]): Outgoing[] {
  const columns = parentColumns[table];
  if (!columns) return changes;
  const byKey = new Map(changes.map((change) => [change.key, change]));
  const sorted = new Set<Outgoing>();
  const add = (change: Outgoing, below: Set<Outgoing>) => {
    if (sorted.has(change) || below.has(change)) return;
    below.add(change);
    for (const column of columns) {
      const parent = byKey.get(String(change.body?.[column] ?? ''));
      if (parent) add(parent, below);
    }
    sorted.add(change);
  };
  for (const change of changes) add(change, new Set());
  return [...sorted];
}

/** Writes a record as it travelled. What isn't said gets the usual value. */
async function write(sql: Sql, shape: Shape, key: string, body: Body, isNew: boolean): Promise<void> {
  const { table, keys, columns, usual } = shape;
  const values = keyValues(shape, key);
  if (isNew) {
    const said = columns.filter((name) => body[name] !== undefined);
    const names = [...keys, ...said, ...(table === 'playthroughs' ? ['is_current'] : [])];
    const all = [...values, ...said.map((name) => body[name]), ...(table === 'playthroughs' ? [0] : [])];
    await sql.run(
      `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      ...all,
    );
    return;
  }
  if (columns.length === 0) return;
  const sets = columns.map(
    (name) => `${name} = ${body[name] === undefined ? (usual.get(name) ?? 'NULL') : '?'}`,
  );
  await sql.run(
    `UPDATE ${table} SET ${sets.join(', ')} WHERE ${keys.map((name) => `${name} = ?`).join(' AND ')}`,
    ...columns.flatMap((name) => (body[name] === undefined ? [] : [body[name]])),
    ...values,
  );
}

type Found = { key: string; body: string };

/** How these records are on this device right now. */
async function readMine(sql: Sql, shape: Shape, keys: string[]): Promise<Map<string, Body>> {
  const mine = new Map<string, Body>();
  for (const some of inParts(keys)) {
    const rows = await sql.all<Found>(
      `SELECT * FROM (${shape.select}) WHERE key IN (${some.map(() => '?').join(', ')})`,
      ...some,
    );
    for (const { key, body } of rows) mine.set(key, parseBody(body)!);
  }
  return mine;
}

/** The versions both sides last agreed on, for these rows. */
async function readAgreed(sql: Sql, table: Table, keys: string[]): Promise<Map<string, Body | null>> {
  const agreed = new Map<string, Body | null>();
  for (const some of inParts(keys)) {
    const rows = await sql.all<{ key: string; body: string | null }>(
      `SELECT key, body FROM sync_rows WHERE record = ? AND key IN (${some.map(() => '?').join(', ')})`,
      table,
      ...some,
    );
    for (const { key, body } of rows) agreed.set(key, parseBody(body));
  }
  return agreed;
}

/** What one record becomes on this device. */
type Step = { shape: Shape; key: string; mine: Body | null; body: Body | null; twin: Body | null };

const gameOf = ({ shape: { table }, key, mine, body }: Step): string | null => {
  if (table === 'library_entries') return key;
  if (table === 'playthroughs') return String((body ?? mine)?.game_id);
  return null;
};

/** What `hidden_parts` calls the records of this table. */
const kindOf = (table: Table) => Object.keys(tableOfHidden).find((one) => tableOfHidden[one] === table);

/**
 * The journal's side of the sync: what has changed here, and how to take in what changed elsewhere. It
 * never talks to the server itself. That is in `src/state/sync`, and docs/SYNC.md explains the whole of it.
 */
export function createSyncRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;
  const kept = createKeptVersions(db, tools);

  // The code that joins the devices, and how far this one has read. Null when the sync is off.
  async function readLink(sql: Sql): Promise<SyncLink | null> {
    const rows = await sql.all<{ key: StateKey; value: string }>('SELECT key, value FROM sync_state');
    const state = new Map(rows.map(({ key, value }) => [key, value]));
    const secret = state.get('secret');
    if (!secret) return null;
    return {
      secret,
      cursor: Number(state.get('cursor') ?? 0),
      paused: state.get('paused') === 'restored' ? 'restored' : null,
      lastAt: state.get('lastAt') ?? null,
    };
  }

  const isHidden = async (sql: Sql, table: Table, key: string) => {
    const kind = kindOf(table);
    if (!kind) return false;
    const found = await sql.first(
      "SELECT 1 FROM hidden_parts WHERE record = ? AND record_id = ? AND parts <> ''",
      kind,
      key,
    );
    return found !== null;
  };

  // Puts words that lost against another version aside, so the player can still pick them.
  const keepWords = async (
    sql: Sql,
    table: Table,
    key: string,
    about: Body | null,
    lost: LostWords[],
    wasHidden: boolean,
  ) => {
    const { game_id: gameId } = about ?? {};
    for (const { part, value } of lost) {
      await sql.run(
        `INSERT INTO kept_versions (id, record, record_id, part, value, of_game, was_hidden, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        table,
        key,
        part,
        String(value),
        table === 'library_entries' ? key : gameId === undefined ? null : String(gameId),
        wasHidden ? 1 : 0,
        now().toISOString(),
      );
    }
  };

  /** Pictures never change, and come by themselves. One that is still used here is sent again. */
  async function takePictures(sql: Sql, records: Incoming[]): Promise<boolean> {
    let changed = false;
    for (const record of records) {
      const has = await sql.first<{ unused: number }>(
        `SELECT ${unusedPicture} AS unused FROM pictures WHERE id = ?`,
        record.key,
      );
      if (!record.body && has?.unused) {
        await sql.run('DELETE FROM pictures WHERE id = ?', record.key);
        changed = true;
      }
      await noteAgreed(sql, record, record.seq, record.body && !has ? 1 : 0);
    }
    return changed;
  }

  // Empties the journal before another one takes its place. It goes backward through the tables, so nothing
  // is left pointing at a row that is gone.
  async function empty(sql: Sql): Promise<void> {
    for (const table of [...syncTables].reverse()) {
      // Pictures that are used again needn't be fetched. The rest goes when the app starts.
      if (table === 'pictures' || table === 'settings') continue;
      await sql.exec(`DELETE FROM ${table}`);
    }
    await sql.exec('DELETE FROM drafts; DELETE FROM sync_rows;');
  }

  return {
    ...kept,

    link: (): Promise<SyncLink | null> => db.read(readLink),

    /**
     * Remembers the code. Everything is compared from the start. With `isPaused` nothing goes out before
     * `takeIn` has replaced what is here.
     */
    connect: (secret: string, isPaused = false): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.exec('DELETE FROM sync_rows; DELETE FROM sync_state;');
        await setState(sql, 'secret', secret);
        if (isPaused) await setState(sql, 'paused', 'restored');
      }),

    /** Lets go of the others. The journal stays as it is. */
    disconnect: (): Promise<void> =>
      db.transaction((sql) => sql.exec('DELETE FROM sync_rows; DELETE FROM sync_state;')),

    /** After a restore: what is here now goes to the other devices too. */
    resume: (): Promise<void> =>
      db.transaction((sql) => sql.exec("DELETE FROM sync_state WHERE key = 'paused'")),

    noteDone: (): Promise<void> => db.quietTransaction((sql) => setState(sql, 'lastAt', now().toISOString())),

    /** Whether there is more here than the sample game. */
    hasOwnGames: (): Promise<boolean> =>
      db.read(async (sql) =>
        Boolean(
          await sql.first(
            `SELECT 1 FROM games WHERE deleted_at IS NULL
               AND id NOT IN (SELECT value FROM settings WHERE key = 'sampleGame')
             UNION SELECT 1 FROM thoughts WHERE deleted_at IS NULL`,
          ),
        ),
      ),

    /**
     * Everything that is different from what the server has, in an order in which it always makes
     * sense: what others point at comes first, and what was deleted comes last.
     */
    changes: (): Promise<Outgoing[]> =>
      db.read(async (sql) => {
        // A backup can have been restored since the last question.
        if ((await readLink(sql))?.paused) return [];
        // For every table: compare each row with the version both sides agreed on. `IS NOT` also finds rows
        // that the server has never seen.
        const shapes = await readShapes(sql);
        const added: Outgoing[] = [];
        const gone: Outgoing[] = [];
        for (const table of syncTables) {
          const select = `${shapes.get(table)!.select}${table === 'pictures' ? ` AND NOT (${unusedPicture})` : ''}`;
          const rows = await sql.all<Found & { old: string | null; seq: number | null }>(
            `SELECT now.key, now.body, agreed.body AS old, agreed.seq FROM (${select}) AS now
             LEFT JOIN sync_rows AS agreed ON agreed.record = '${table}' AND agreed.key = now.key
             WHERE agreed.body IS NOT now.body`,
          );
          const changed: Outgoing[] = [];
          for (const { key, body, old, seq } of rows) {
            const now = parseBody(body);
            if (!isSameBody(now, parseBody(old))) changed.push({ table, key, body: now, base: seq ?? 0 });
            // The same values in other words, such as 1 and 1.0. Next time they are found equal at once.
            else
              await sql.run('UPDATE sync_rows SET body = ? WHERE record = ? AND key = ?', body, table, key);
          }
          added.push(...parentsFirst(table, changed));
          // A setting is never deleted, and one that no longer travels isn't gone.
          if (table === 'settings') continue;
          // Agreed on once and not here any more means that it was deleted here.
          const missing = await sql.all<{ key: string; seq: number }>(
            `SELECT key, seq FROM sync_rows WHERE record = '${table}' AND body IS NOT NULL AND waits = 0
               AND key NOT IN (SELECT key FROM (${select}))`,
          );
          gone.unshift(...missing.map(({ key, seq }) => ({ table, key, body: null, base: seq })));
        }
        return [...added, ...gone];
      }),

    /** The server has these now. `cursor` says that nothing else happened there in between. */
    noteSent: (sent: AnyIncoming[], cursor: number | null): Promise<void> =>
      db.quietTransaction(async (sql) => {
        for (const record of sent) await noteAgreed(sql, record as Incoming, record.seq);
        if (cursor !== null) await setState(sql, 'cursor', String(cursor));
      }),

    /**
     * Puts what came from the server into the journal, all of it or nothing. It gives back false and
     * changes nothing when something it would change is open for writing.
     */
    takeIn: async (
      all: AnyIncoming[],
      cursor: number,
      { isOpen = () => false, replaces = false }: TakeInOptions = {},
    ): Promise<{ done: boolean; arrived: { table: Table; key: string }[] }> => {
      const held = { done: false, arrived: [], changed: false };
      const records = all.filter((record): record is Incoming =>
        (syncTables as readonly string[]).includes(record.table),
      );
      // **Step 1: decide, without touching anything.** For each row there are three versions: the one both
      // agreed on, the one here and the one that came. Comparing them says who changed what.
      const { done, arrived } = await db.rebuild(
        async (sql) => {
          if (!replaces && (await readLink(sql))?.paused) return held;
          const shapes = await readShapes(sql);
          // Settings of a fresh app are newer than the ones the player made long ago elsewhere.
          const isFirst = !(await sql.first('SELECT 1 FROM sync_rows LIMIT 1'));
          if (replaces) await empty(sql);
          const steps: Step[] = [];
          const losses: (() => Promise<void>)[] = [];
          for (const table of syncTables) {
            const its = records.filter((record) => record.table === table);
            if (its.length === 0 || table === 'pictures') continue;
            const shape = shapes.get(table)!;
            const keys = its.map(({ key }) => key);
            const mine = await readMine(sql, shape, keys);
            const agreed = await readAgreed(sql, table, keys);
            for (const { key, body: theirs } of its) {
              const here = mine.get(key) ?? null;
              const { body, lost, twin } = mergeRecord(
                { base: agreed.get(key) ?? null, mine: here, theirs },
                shape.rules,
                isFirst && table === 'settings',
              );
              if (lost.length) {
                const wasHidden = await isHidden(sql, table, key);
                losses.push(() => keepWords(sql, table, key, body ?? here ?? theirs, lost, wasHidden));
              }
              if (isSameBody(here, body) && !twin) continue;
              const step = { shape, key, mine: here, body, twin };
              const ids = [key, gameOf(step), here?.parent_id, body?.parent_id].flatMap((id) => id ?? []);
              // The player is writing in it right now. Everything waits, because half a change could leave
              // links to nowhere.
              if (isOpen(table, ids.map(String))) return held;
              steps.push(step);
            }
          }

          const pictures = records.filter(({ table }) => table === 'pictures');
          const hadPictures = await takePictures(sql, pictures);
          if (steps.length) {
            // **Step 2: write.** The rules that guard the tables are off meanwhile, since the journal is
            // only whole again at the end.
            const restoreGuards = await dropGuards(sql);
            const games = new Set(steps.flatMap((step) => gameOf(step) ?? []));
            const before = await unpackRuns(sql, games);
            const current = new Map(before);
            for (const { shape, key, body } of steps) {
              if (shape.table === 'library_entries' && body)
                current.set(key, String(body[currentRun] ?? '') || null);
            }
            // What was deleted goes first, from the last table to the first.
            for (const { shape, key, mine, body } of [...steps].reverse()) {
              if (body || !mine) continue;
              const values = keyValues(shape, key);
              await sql.run(
                `DELETE FROM ${shape.table} WHERE ${shape.keys.map((name) => `${name} = ?`).join(' AND ')}`,
                ...values,
              );
            }
            // Both sides changed something that can't be one, such as a drawing. Then both stay, and one
            // gets another name.
            const twins: { kind: string; key: string; id: string }[] = [];
            for (const { shape, key, mine, body, twin } of steps) {
              if (body) await write(sql, shape, key, body, !mine);
              if (twin) {
                const { here: _, deleted_at: __, ...rest } = twin;
                const id = newId();
                const name = shape.columns.includes('name') && { name: `${rest.name} (other version)` };
                await write(sql, shape, id, { ...rest, ...name }, true);
                const kind = kindOf(shape.table);
                // A drawing has nothing to hide of its own. It follows its note.
                if (kind) twins.push({ kind, key, id });
              }
            }
            // Once everything has come in, or the other version would tell what is hidden on the first.
            for (const { kind, key, id } of twins) {
              await sql.run(
                `INSERT INTO hidden_parts (record, record_id, game_id, parts, label, shown_in, created_at, updated_at)
                 SELECT record, ?, game_id, parts, label, shown_in, created_at, updated_at
                 FROM hidden_parts WHERE record = ? AND record_id = ?`,
                id,
                kind,
                key,
              );
            }
            await packRuns(sql, current, before);
            // **Step 3: mend and check.** If a link still led nowhere, the error undoes everything that was
            // done here.
            await repairJournal(sql, async (table, rowid) => {
              const shape = shapes.get(table);
              const row = shape && (await sql.first<Found>(`${shape.select} AND ${table}.rowid = ?`, rowid));
              if (!row) return;
              const body = parseBody(row.body)!;
              const was = (await readAgreed(sql, table, [row.key])).get(row.key);
              const lost = (shape.rules.words ?? []).filter(
                (part) => body[part] !== undefined && body[part] !== was?.[part],
              );
              const words = lost.map((part) => ({ part, value: body[part] }));
              if (table === 'maps' && body.drawing !== was?.drawing) {
                const value = wordsOn(readDrawing(body.drawing as string | null));
                if (value) words.push({ part: 'drawing', value });
              }
              await keepWords(sql, table, row.key, body, words, await isHidden(sql, table, row.key));
            });
            await restoreGuards();
            if ((await sql.all('PRAGMA foreign_key_check')).length > 0) {
              throw new Error('The journal would have broken links after the sync.');
            }
          }
          // **Step 4: remember** what lost, what is agreed on now, and how far this device has read.
          for (const keep of losses) await keep();
          for (const record of records)
            if (record.table !== 'pictures') await noteAgreed(sql, record, record.seq);
          await setState(sql, 'cursor', String(cursor));
          if (replaces) await sql.exec("DELETE FROM sync_state WHERE key = 'paused'");
          return {
            done: true,
            arrived: steps.map(({ shape: { table }, key }) => ({ table, key })),
            changed: replaces || hadPictures || steps.length > 0 || losses.length > 0,
          };
        },
        ({ changed }) => changed,
      );
      return { done, arrived };
    },

    /** The JPEG of a picture, in base64, to send it. */
    readPicture: (id: string): Promise<string | null> =>
      db.read(
        async (sql) =>
          (await sql.first<{ data: string }>('SELECT data FROM pictures WHERE id = ?', id))?.data ?? null,
      ),

    /** Pictures that are used here and still have to come. Covers first, because Home shows those. */
    waitingPictures: (): Promise<string[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<{ id: string }>(
          `SELECT pictures.key AS id FROM sync_rows AS pictures WHERE record = 'pictures' AND waits = 1
             AND NOT (${unusedPicture.replaceAll('pictures.id', 'pictures.key')})
           ORDER BY NOT EXISTS (SELECT 1 FROM games WHERE instr(games.cover, pictures.key) > 0), key`,
        );
        return rows.map(({ id }) => id);
      }),

    /** `isLast` has the screens look again, which would be too much after each one. */
    putPicture: (id: string, data: string, isLast: boolean): Promise<void> => {
      const put = async (sql: Sql) => {
        const row = await sql.first<{ body: string }>(
          "SELECT body FROM sync_rows WHERE record = 'pictures' AND key = ? AND waits = 1 AND body IS NOT NULL",
          id,
        );
        if (!row) return;
        const { width, height, created_at: at } = parseBody(row.body)!;
        const values: SqlValue[] = [id, data, width, height, at];
        await sql.run(
          'INSERT OR IGNORE INTO pictures (id, data, width, height, created_at) VALUES (?, ?, ?, ?, ?)',
          ...values,
        );
        await sql.run("UPDATE sync_rows SET waits = 0 WHERE record = 'pictures' AND key = ?", id);
      };
      return isLast ? db.transaction(put) : db.quietTransaction(put);
    },
  };
}

export type SyncRepository = ReturnType<typeof createSyncRepository>;
