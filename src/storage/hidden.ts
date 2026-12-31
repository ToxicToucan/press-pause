/**
 * Spoilers. `readHider` gives what takes hidden parts out of a record. Every other file here uses
 * it before a record leaves this folder, so a screen can't show them by mistake.
 */

import {
  hide,
  parseHidden,
  toParts,
  type HiddenParts,
  type HideableKind,
  type HideableRecords,
} from '@/domain/journal/hidden';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';

type HiddenRow = {
  record: HideableKind;
  record_id: string;
  parts: string;
  label: string | null;
  is_shown: number;
};

export type SavedHidden = HiddenParts & {
  /** Unlocked for this playthrough. The parts stay on the list, for hiding them again. */
  isShown: boolean;
};

const selectHidden = `
  SELECT record, record_id, parts, label,
    shown_in IS NOT NULL AND EXISTS (
      SELECT 1 FROM playthroughs WHERE id = shown_in AND is_current = 1
    ) AS is_shown
  FROM hidden_parts WHERE parts <> ''`;

export type Hider = {
  <K extends HideableKind>(kind: K, record: HideableRecords[K]): HideableRecords[K];
  hides: (kind: HideableKind, id: string, part: string) => boolean;
  /** Whether anything at all about it is hidden right now. */
  hidesAny: (kind: HideableKind, id: string) => boolean;
};

/**
 * Takes hidden parts out of records. Everything a screen, a search, a recap or a
 * readable copy gets has been through this. Without a game it covers all of them.
 */
export async function readHider(sql: Sql, gameId?: string): Promise<Hider> {
  const rows = await (gameId
    ? sql.all<HiddenRow>(`${selectHidden} AND game_id = ?`, gameId)
    : sql.all<HiddenRow>(selectHidden));
  const known = new Map(
    rows
      .filter(({ is_shown: isShown }) => !isShown)
      .map(({ record, record_id: id, parts, label }) => [
        `${record}/${id}`,
        { parts: toParts(parts), label } satisfies HiddenParts,
      ]),
  );
  const hider = <K extends HideableKind>(kind: K, record: HideableRecords[K]) =>
    hide(kind, record, known.get(`${kind}/${record.id}`));
  return Object.assign(hider, {
    hides: (kind: HideableKind, id: string, part: string) =>
      known.get(`${kind}/${id}`)?.parts.includes(part) ?? false,
    hidesAny: (kind: HideableKind, id: string) => known.has(`${kind}/${id}`),
  });
}

/** Hides parts of a record the app adds by itself, inside the change that adds it. */
export const saveHidden = (
  sql: Sql,
  { gameId, kind, id, at }: { gameId: string; kind: HideableKind; id: string; at: string },
  { parts, label }: HiddenParts,
) =>
  sql.run(
    `INSERT INTO hidden_parts (record, record_id, game_id, parts, label, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT (record, record_id) DO UPDATE SET parts = excluded.parts, label = excluded.label,
       shown_in = NULL, updated_at = excluded.updated_at, version = version + 1`,
    kind,
    id,
    gameId,
    parts.join(' '),
    label,
    at,
  );

/** Hiding parts and showing them again. `reveal` is the one way to the whole record. */
export function createHiddenRepository(db: Database, tools: RecordTools) {
  const { now } = tools;
  return {
    /** Null when nothing was ever hidden. */
    find: (kind: HideableKind, id: string): Promise<SavedHidden | null> =>
      db.read(async (sql) => {
        const row = await sql.first<HiddenRow>(`${selectHidden} AND record = ? AND record_id = ?`, kind, id);
        return row && { parts: toParts(row.parts), label: row.label, isShown: row.is_shown === 1 };
      }),

    /** Hides exactly these parts. None at all shows everything again. */
    set: (gameId: string, kind: HideableKind, id: string, input: HiddenParts): Promise<void> =>
      db.transaction((sql) =>
        saveHidden(sql, { gameId, kind, id, at: now().toISOString() }, parseHidden(kind, input)),
      ),

    /** Unlocks it for the rest of this playthrough, or hides the same parts again. A checklist takes its steps along. */
    setShown: (kind: HideableKind, id: string, shown: boolean): Promise<void> =>
      db.transaction(async (sql) => {
        const these = `record = ?1 AND (record_id = ?2 OR record_id IN (
          SELECT id FROM entries WHERE ?1 = 'entry' AND parent_id = ?2
        ))`;
        const row = await sql.first<{ game_id: string }>(
          `SELECT game_id FROM hidden_parts WHERE ${these}`,
          kind,
          id,
        );
        if (!row) return;
        await sql.run(
          `UPDATE hidden_parts SET shown_in = ?3, updated_at = ?4, version = version + 1 WHERE ${these}`,
          kind,
          id,
          shown ? (await ensurePlaythrough(sql, row.game_id, tools)).id : null,
          now().toISOString(),
        );
      }),

    /** How many things have something hidden right now. */
    count: (): Promise<number> =>
      db.read(async (sql) => {
        const rows = await sql.all<HiddenRow>(selectHidden);
        return rows.filter(({ is_shown: isShown }) => !isShown).length;
      }),
  };
}

export type HiddenRepository = ReturnType<typeof createHiddenRepository>;
