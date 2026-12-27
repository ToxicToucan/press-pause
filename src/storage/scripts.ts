import { clueKinds, toClues } from '@/domain/clues';
import { formatDate, today } from '@/domain/dates';
import { discoveryTypes, type DiscoveryType, type EntryKind } from '@/domain/entry';
import { ValidationError } from '@/domain/errors';
import { nameWhenHidden, type HideableKind } from '@/domain/hidden';
import { titleOf } from '@/domain/markdown';
import { thoughtKinds } from '@/domain/review';
import {
  parsePartTitle,
  scriptKinds,
  toScriptKind,
  type NoteSource,
  type NoteText,
  type Script,
  type ScriptKind,
  type ScriptNote,
  type ScriptPage,
} from '@/domain/script';

import type { Database, Sql } from './database';
import { notInDeletedRun, type RecordTools } from './games';
import { readHider } from './hidden';

/** A part that shows, for queries about script_parts: scripts are on, and neither it nor its script is deleted. */
export const shownPart = `script_parts.deleted_at IS NULL
  AND script_parts.script_id IN (SELECT id FROM scripts WHERE deleted_at IS NULL)
  AND EXISTS (SELECT 1 FROM settings WHERE key = 'scripts' AND value = 'on')`;

/** A game has one script, so an older one can't come back beside it. */
export async function checkNoScript(sql: Sql, id: string): Promise<void> {
  const other = await sql.first(
    `SELECT 1 FROM scripts AS other JOIN scripts AS mine ON mine.id = ?
     WHERE other.deleted_at IS NULL AND other.game_id = mine.game_id AND other.id <> mine.id`,
    id,
  );
  if (other) throw new ValidationError('This game has another script now. Delete that one first.');
}

type SourceRow = Record<string, string | null> & { id: string };

/** What each kind of source needs. Every row is one that isn't deleted, from any playthrough. */
const queries: Record<Exclude<NoteSource, 'game'>, string> = {
  entry: `SELECT id, playthrough_id, kind, discovery_type, text, details, needs, clues, solution, parent_id
    FROM entries WHERE deleted_at IS NULL AND ${notInDeletedRun('entries')}`,
  person: `SELECT id, playthrough_id, kind, name, description, notes
    FROM people WHERE deleted_at IS NULL AND ${notInDeletedRun('people')}`,
  place: `SELECT id, playthrough_id, name, notes
    FROM places WHERE deleted_at IS NULL AND ${notInDeletedRun('places')}`,
  session: `SELECT id, playthrough_id, place, doing, next_step, accomplished, notes, played_at
    FROM sessions WHERE deleted_at IS NULL AND ${notInDeletedRun('sessions')}`,
  review: `SELECT id, playthrough_id, kind, text, day
    FROM reviews WHERE deleted_at IS NULL AND ${notInDeletedRun('reviews')}`,
  photo: `SELECT id, playthrough_id, description, picture_id
    FROM photos WHERE deleted_at IS NULL AND (playthrough_id IS NULL OR ${notInDeletedRun('photos')})`,
};

type Told = Pick<ScriptNote, 'title' | 'about' | 'texts' | 'isHidden'> & { pictureId?: string | null };
/** Whether a part may show, by its name in src/domain/hidden.ts. */
type Shows = (part: string) => boolean;

const written = (texts: (NoteText | null | false)[]): NoteText[] =>
  texts.filter((text): text is NoteText => Boolean(text && text.text.trim()));

/** What there is to say about each kind, without its hidden parts. */
const tellers: Record<
  Exclude<NoteSource, 'game'>,
  (row: SourceRow, shows: Shows, label: string | null) => Told
> = {
  entry: (row, shows, label) => {
    const kind = row.kind as EntryKind;
    const type = shows('type') ? (row.discovery_type as DiscoveryType | null) : null;
    const isCode = type === 'code';
    const isHidden = !shows('text');
    const text = row.text!;
    return {
      title: isHidden ? nameWhenHidden(kind, label) : isCode ? text : titleOf(text),
      about: kind === 'todo' ? 'To-do' : type ? discoveryTypes[type] : 'Note',
      isHidden,
      texts: written([
        !isHidden && { label: null, text, isCode },
        shows('details') && { label: null, text: row.details ?? '' },
        shows('needs') && { label: 'Needs', text: row.needs ?? '' },
        ...(shows('clues') ? toClues(row.clues ?? '[]') : []).map((clue) => ({
          label: clueKinds[clue.kind],
          text: clue.text,
        })),
        shows('solution') && { label: 'It turned out', text: row.solution ?? '' },
      ]),
    };
  },
  person: (row, shows, label) => {
    const kind = row.kind === 'group' ? 'group' : 'person';
    const isHidden = !shows('name');
    const title = isHidden ? nameWhenHidden(kind, label) : row.name!;
    return {
      title,
      about: kind === 'group' ? 'Group' : 'Character',
      isHidden,
      texts: written([
        { label: null, text: title },
        shows('description') && { label: null, text: row.description ?? '' },
        shows('notes') && { label: null, text: row.notes ?? '' },
      ]),
    };
  },
  place: (row, shows, label) => {
    const isHidden = !shows('name');
    const title = isHidden ? nameWhenHidden('place', label) : row.name!;
    return {
      title,
      about: 'Place',
      isHidden,
      texts: written([
        { label: null, text: title },
        shows('notes') && { label: null, text: row.notes ?? '' },
      ]),
    };
  },
  session: (row, shows, label) => {
    const texts = written([
      shows('notes') && { label: null, text: row.notes ?? '' },
      shows('accomplished') && { label: 'Got done', text: row.accomplished ?? '' },
      shows('doing') && { label: 'Doing', text: row.doing ?? '' },
      shows('place') && { label: 'Where', text: row.place ?? '' },
      shows('nextStep') && { label: 'Next', text: row.next_step ?? '' },
    ]);
    const hides = ['notes', 'accomplished', 'doing', 'place', 'nextStep'].some((part) => !shows(part));
    const isHidden = texts.length === 0 && hides;
    const day = formatDate(today(new Date(row.played_at!)));
    return {
      title: isHidden ? nameWhenHidden('session', label) : texts.length > 0 ? titleOf(texts[0].text) : day,
      about: `Session, ${day}`,
      isHidden,
      texts,
    };
  },
  review: (row) => ({
    title: titleOf(row.text!),
    about: `${
      Object.hasOwn(thoughtKinds, row.kind!) ? thoughtKinds[row.kind as keyof typeof thoughtKinds] : 'Thoughts'
    }, ${formatDate(row.day!)}`,
    isHidden: false,
    texts: [{ label: null, text: row.text! }],
  }),
  photo: (row, shows, label) => {
    const isHidden = !shows('description') || !shows('picture');
    const title = isHidden ? (label ?? 'Hidden photo') : (row.description ?? 'Photo');
    return {
      title: titleOf(title),
      about: 'Photo',
      isHidden,
      pictureId: shows('picture') ? row.picture_id : null,
      texts: [{ label: null, text: title }],
    };
  },
};

type NoteRow = { id: string; part_id: string | null; source: NoteSource; source_id: string; is_used: number };

/** `isWhole` is only for a file the player wants the hidden parts in. */
async function readNotes(sql: Sql, gameId: string, isWhole: boolean): Promise<ScriptNote[]> {
  const rows = await sql.all<NoteRow>(
    `SELECT script_notes.id, parts.id AS part_id, source, source_id, is_used FROM script_notes
     LEFT JOIN script_parts AS parts ON parts.id = script_notes.part_id AND parts.deleted_at IS NULL
       AND parts.script_id IN (SELECT id FROM scripts WHERE deleted_at IS NULL)
     WHERE script_notes.game_id = ? ORDER BY script_notes.created_at, script_notes.id`,
    gameId,
  );
  if (rows.length === 0) return [];
  const hider = await readHider(sql, gameId);
  const labels = new Map(
    (
      await sql.all<{ record: string; record_id: string; label: string | null }>(
        'SELECT record, record_id, label FROM hidden_parts WHERE game_id = ?',
        gameId,
      )
    ).map(({ record, record_id: id, label }) => [`${record}/${id}`, label]),
  );
  const run = await sql.first<{ id: string }>(
    'SELECT id FROM playthroughs WHERE game_id = ? AND is_current = 1 AND deleted_at IS NULL',
    gameId,
  );
  const told = new Map<string, Told & Pick<ScriptNote, 'canOpen' | 'hidesSome'>>();
  for (const [source, query] of Object.entries(queries) as [Exclude<NoteSource, 'game'>, string][]) {
    const ids = rows.filter((row) => row.source === source).map((row) => row.source_id);
    if (ids.length === 0) continue;
    const found = await sql.all<SourceRow>(
      `${query} AND game_id = ? AND id IN (SELECT value FROM json_each(?))`,
      gameId,
      JSON.stringify(ids),
    );
    for (const row of found) {
      let hidesSome = false;
      const shows = (part: string) => {
        const isShown =
          source === 'review' ||
          !(
            hider.hides(source as HideableKind, row.id, part) ||
            // A step says what its checklist hides.
            (source === 'entry' && row.parent_id && hider.hides('entry', row.parent_id, 'steps'))
          );
        hidesSome ||= !isShown;
        return isWhole || isShown;
      };
      const words = tellers[source](row, shows, labels.get(`${source}/${row.id}`) ?? null);
      const canOpen = row.playthrough_id === null || row.playthrough_id === run?.id;
      told.set(`${source}/${row.id}`, {
        ...words,
        about: canOpen ? words.about : `${words.about}, another playthrough`,
        hidesSome,
        canOpen,
      });
    }
  }
  if (rows.some(({ source }) => source === 'game')) {
    const row = await sql.first<{ review: string | null }>(
      'SELECT review FROM library_entries WHERE game_id = ?',
      gameId,
    );
    if (row?.review?.trim()) {
      told.set(`game/${gameId}`, {
        title: titleOf(row.review),
        about: 'Your review',
        texts: [{ label: null, text: row.review }],
        isHidden: false,
        hidesSome: false,
        canOpen: true,
      });
    }
  }
  // What was deleted isn't there until it comes back.
  return rows.flatMap(({ id, part_id: partId, source, source_id: sourceId, is_used: used }) => {
    const words = told.get(`${source}/${sourceId}`);
    return words ? [{ ...words, pictureId: words.pictureId ?? null, id, partId, source, sourceId, isUsed: used === 1 }] : [];
  });
}

async function readScript(sql: Sql, gameId: string): Promise<Script | null> {
  const row = await sql.first<{ id: string; kind: string }>(
    'SELECT id, kind FROM scripts WHERE game_id = ? AND deleted_at IS NULL',
    gameId,
  );
  if (!row) return null;
  const parts = await sql.all<{ id: string; title: string; text: string | null }>(
    `SELECT id, title, text FROM script_parts WHERE script_id = ? AND deleted_at IS NULL
     ORDER BY position, created_at, id`,
    row.id,
  );
  return {
    id: row.id,
    kind: toScriptKind(row.kind),
    parts: parts.map((part) => ({ ...part, text: part.text ?? '' })),
  };
}

export type NoteRef = Pick<ScriptNote, 'source' | 'sourceId'>;
/** Everything Undo needs to put a note back. */
export type TakenNote = { id: string; row: Record<string, string | number | null> };

/** Scripts for videos. A game has one at most, and links to what the player wants to use in it. */
export function createScriptRepository(db: Database, { now, newId }: RecordTools) {
  const touch = (sql: Sql, table: 'scripts' | 'script_parts' | 'script_notes', set: string, id: string) => {
    const at = now().toISOString();
    return sql.run(
      `UPDATE ${table} SET ${set}, updated_at = ?1, version = version + 1 WHERE id = ?2`,
      at,
      id,
    );
  };
  const addPart = async (sql: Sql, gameId: string, scriptId: string, title: string) => {
    const id = newId();
    const at = now().toISOString();
    await sql.run(
      `INSERT INTO script_parts (id, game_id, script_id, title, position, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, (SELECT coalesce(max(position), 0) + 1 FROM script_parts WHERE script_id = ?3), ?5, ?5)`,
      id,
      gameId,
      scriptId,
      parsePartTitle(title),
      at,
    );
    return id;
  };
  const mustHavePart = async (sql: Sql, gameId: string, id: string | null) => {
    if (id === null) return;
    const found = await sql.first(
      `SELECT 1 FROM script_parts WHERE id = ? AND game_id = ? AND deleted_at IS NULL
       AND script_id IN (SELECT id FROM scripts WHERE deleted_at IS NULL)`,
      id,
      gameId,
    );
    if (!found) throw new ValidationError('This part is no longer here.');
  };

  return {
    find: (gameId: string): Promise<ScriptPage> =>
      db.read(async (sql) => ({
        script: await readScript(sql, gameId),
        notes: await readNotes(sql, gameId, false),
      })),

    /** With the hidden parts too. Only for a file, when the player asks for them. */
    findWhole: (gameId: string): Promise<ScriptPage> =>
      db.read(async (sql) => ({
        script: await readScript(sql, gameId),
        notes: await readNotes(sql, gameId, true),
      })),

    start: (gameId: string, kind: ScriptKind): Promise<string> =>
      db.transaction(async (sql) => {
        if (await readScript(sql, gameId)) throw new ValidationError('This game has a script already.');
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          'INSERT INTO scripts (id, game_id, kind, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)',
          id,
          gameId,
          kind,
          at,
        );
        for (const title of scriptKinds[kind].parts) await addPart(sql, gameId, id, title);
        return id;
      }),

    remove: (id: string): Promise<void> =>
      db.transaction(async (sql) => {
        await touch(sql, 'scripts', 'deleted_at = ?1', id);
      }),
    restore: (id: string): Promise<void> =>
      db.transaction(async (sql) => {
        await checkNoScript(sql, id);
        await touch(sql, 'scripts', 'deleted_at = NULL', id);
      }),

    addPart: (gameId: string, title: string): Promise<string> =>
      db.transaction(async (sql) => {
        const script = await readScript(sql, gameId);
        if (!script) throw new ValidationError('This script is no longer here.');
        return addPart(sql, gameId, script.id, title);
      }),
    renamePart: (id: string, title: string): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run(
          'UPDATE script_parts SET title = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          parsePartTitle(title),
          now().toISOString(),
          id,
        );
      }),
    /** The parts in this order. One that isn't named keeps its place. */
    orderParts: (ids: string[]): Promise<void> =>
      db.transaction(async (sql) => {
        for (const [index, id] of ids.entries()) await touch(sql, 'script_parts', `position = ${index + 1}`, id);
      }),
    /** Its notes wait with the others until it comes back. */
    removePart: (id: string): Promise<void> =>
      db.transaction(async (sql) => {
        await touch(sql, 'script_parts', 'deleted_at = ?1', id);
      }),
    restorePart: (id: string): Promise<void> =>
      db.transaction(async (sql) => {
        await touch(sql, 'script_parts', 'deleted_at = NULL', id);
      }),

    /** Puts things from the journal in a part, or saves them for later without one. */
    addNotes: (gameId: string, partId: string | null, refs: NoteRef[]): Promise<void> =>
      db.transaction(async (sql) => {
        await mustHavePart(sql, gameId, partId);
        const saved = await readNotes(sql, gameId, false);
        const start = now().getTime();
        for (const [index, { source, sourceId }] of refs.entries()) {
          // One after the other, so they stay in the order they were picked in.
          const at = new Date(start + index).toISOString();
          const mine = saved.filter((note) => note.source === source && note.sourceId === sourceId);
          if (partId === null ? mine.length > 0 : mine.some((note) => note.partId === partId)) continue;
          // One that was waiting has found its part.
          const waiting = mine.find((note) => note.partId === null);
          if (waiting) {
            await sql.run(
              'UPDATE script_notes SET part_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
              partId,
              at,
              waiting.id,
            );
            continue;
          }
          await sql.run(
            `INSERT INTO script_notes (id, game_id, part_id, source, source_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)`,
            newId(),
            gameId,
            partId,
            source,
            sourceId,
            at,
          );
        }
      }),
    moveNote: (id: string, partId: string | null): Promise<void> =>
      db.transaction(async (sql) => {
        const row = await sql.first<{ game_id: string }>('SELECT game_id FROM script_notes WHERE id = ?', id);
        if (!row) throw new ValidationError('This is no longer here.');
        await mustHavePart(sql, row.game_id, partId);
        await sql.run(
          'UPDATE script_notes SET part_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          partId,
          now().toISOString(),
          id,
        );
      }),
    setUsed: (id: string, isUsed: boolean): Promise<void> =>
      db.transaction(async (sql) => {
        await touch(sql, 'script_notes', `is_used = ${isUsed ? 1 : 0}`, id);
      }),
    /** Undoes saving something for later. */
    takeOutOf: (gameId: string, { source, sourceId }: NoteRef): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run(
          'DELETE FROM script_notes WHERE game_id = ? AND source = ? AND source_id = ? AND part_id IS NULL',
          gameId,
          source,
          sourceId,
        );
      }),
    /** Takes it out of the script. What it links to stays in the journal. */
    takeOut: (ids: string[]): Promise<TakenNote[]> =>
      db.transaction(async (sql) => {
        const taken: TakenNote[] = [];
        for (const id of ids) {
          const row = await sql.first<TakenNote['row']>('SELECT * FROM script_notes WHERE id = ?', id);
          if (!row) continue;
          taken.push({ id, row });
          await sql.run('DELETE FROM script_notes WHERE id = ?', id);
        }
        return taken;
      }),
    putBack: (taken: TakenNote[]): Promise<void> =>
      db.transaction(async (sql) => {
        for (const { row } of taken) {
          const names = Object.keys(row);
          await sql.run(
            `INSERT OR IGNORE INTO script_notes (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
            ...names.map((name) => row[name]),
          );
        }
      }),
  };
}

export type ScriptRepository = ReturnType<typeof createScriptRepository>;
