/** For notes kept in Obsidian: marks of what the app and the folder last agreed on. Never the words. */

import { blankEntry, parseEntryText } from '@/domain/journal/entry';
import { GoneError, ValidationError } from '@/domain/basics/errors';
import { titleOf } from '@/domain/writing/markdown';
import type { PageRef } from '@/domain/writing/notepad';
import { blankPerson } from '@/domain/world/person';
import { sameName } from '@/domain/world/place';
import { tidy } from '@/domain/files/vault-page';

import type { Database, Sql } from './database';
import type { EntryRepository } from './entries';
import type { RecordTools } from './record-tools';
import type { InboxRepository } from './inbox';
import { columns, type WrittenPage } from './notepad-pages';
import type { PersonRepository } from './people';
import type { PlaceRepository } from './places';
import { followRename } from './text-links';

/** A file as it was when it last said the same as the app. */
export type KeptFile = {
  /** Such as `entry/<id>`. */
  page: string;
  /** Inside the folder. Empty once its page was deleted for good, because a path has names in it. */
  path: string;
  textMark: string | null;
  wordsMark: string;
  blockMark: string;
  nameMark: string;
  /** Everything the app put in it. Null means that it has to be compared again. */
  madeMark: string | null;
  size: number | null;
  modified: number | null;
};

/** What the app has for a page, hidden parts too. It never leaves src/storage. */
export type RawPage = { name: string; text: string; gameId: string | null };

/** What came in from the folder for one page. */
type Arrival = {
  ref: WrittenPage;
  /** What the app said when both were compared. Anything newer is left alone until next time. */
  before: RawPage;
  text?: string;
  name?: string;
};

/** Something that has no page in the app yet. */
type Newcomer = {
  kind: 'entry' | 'person' | 'place' | 'thought';
  gameId: string | null;
  name: string;
  text: string;
};

const names = {
  entry: null,
  person: 'name',
  place: 'name',
  notes: null,
  thought: null,
  script: 'title',
} as const satisfies Record<WrittenPage['kind'], string | null>;

const longestName = 100;

/** What a folder in Obsidian needs from the journal, and what it brings back. */
export function createKeptFileRepository(
  db: Database,
  { now }: RecordTools,
  repositories: {
    entries: EntryRepository;
    people: PersonRepository;
    places: PlaceRepository;
    inbox: InboxRepository;
  },
) {
  /** The words of a page, whichever table they are in. */
  async function readPage(sql: Sql, { kind, id }: PageRef): Promise<RawPage | null> {
    if (!(kind in names)) return null;
    const { table, column, id: key } = columns[kind as WrittenPage['kind']];
    const name = names[kind as WrittenPage['kind']];
    const isLoose = kind === 'thought';
    const row = await sql.first<{ name: string | null; text: string | null; game_id: string | null }>(
      `SELECT ${name ?? 'NULL'} AS name, ${column} AS text, ${isLoose ? 'NULL AS game_id' : 'game_id'} FROM ${table}
       WHERE ${key} = ? ${kind === 'notes' ? '' : 'AND deleted_at IS NULL'} ${isLoose ? 'AND entry_id IS NULL' : ''}
       ${isLoose ? '' : 'AND game_id IN (SELECT id FROM games WHERE deleted_at IS NULL)'}`,
      id,
    );
    if (!row) return null;
    const text = row.text ?? '';
    return { name: row.name ?? titleOf(text), text, gameId: row.game_id };
  }

  /** True while a form for it is open or has something in it that isn't saved yet. */
  const isBeingWritten = async (sql: Sql, id: string) =>
    (await sql.first('SELECT 1 FROM drafts WHERE instr(key, ?) > 0', id)) !== null;

  /** Another name for a character, a place or a part of a script. False when it can't have that one. */
  async function rename(sql: Sql, { kind, id }: WrittenPage, name: string): Promise<boolean> {
    if (!name.trim() || Array.from(name).length > (kind === 'script' ? 60 : longestName)) return false;
    if (kind === 'place') {
      const twins = await sql.all<{ name: string }>(
        `SELECT name FROM places WHERE id <> ?1 AND deleted_at IS NULL
         AND playthrough_id = (SELECT playthrough_id FROM places WHERE id = ?1)
         AND parent_id IS (SELECT parent_id FROM places WHERE id = ?1)`,
        id,
      );
      if (twins.some((twin) => sameName(twin.name, name))) return false;
    }
    await sql.run(`UPDATE ${columns[kind].table} SET ${names[kind]} = ? WHERE id = ?`, name, id);
    return true;
  }

  /** Notes down what both sides agreed on. */
  const save = async (sql: Sql, files: KeptFile[]) => {
    for (const file of files) {
      await sql.run(
        `INSERT OR REPLACE INTO kept_files
           (page, path, text_mark, words_mark, block_mark, name_mark, made_mark, size, modified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        file.page,
        file.path,
        file.textMark,
        file.wordsMark,
        file.blockMark,
        file.nameMark,
        file.madeMark,
        file.size,
        file.modified,
      );
    }
  };

  return {
    list: (): Promise<KeptFile[]> =>
      db.read((sql) =>
        sql.all<KeptFile>(
          `SELECT page, path, text_mark AS textMark, words_mark AS wordsMark, block_mark AS blockMark,
             name_mark AS nameMark, made_mark AS madeMark, size, modified FROM kept_files ORDER BY page`,
        ),
      ),

    /** Null when it was deleted, or its game was. */
    find: (ref: PageRef): Promise<RawPage | null> => db.read((sql) => readPage(sql, ref)),

    /** Whether this script is there. Its page only lists its parts. */
    hasScript: (id: string): Promise<boolean> =>
      db.read(
        async (sql) =>
          (await sql.first('SELECT 1 FROM scripts WHERE id = ? AND deleted_at IS NULL', id)) !== null,
      ),

    /** No screen lists these. */
    save: (files: KeptFile[], gone: string[] = []): Promise<void> =>
      db.quietTransaction(async (sql) => {
        await save(sql, files);
        for (const page of gone) await sql.run('DELETE FROM kept_files WHERE page = ?', page);
      }),

    /**
     * Takes over what was written in Obsidian, together with how the file was then. False when it has to
     * wait, because it is being written in the app or changed there meanwhile.
     */
    receive: ({ ref, before, text, name }: Arrival, file: KeptFile): Promise<boolean> =>
      db.transaction(async (sql) => {
        const { kind, id } = ref;
        const page = await readPage(sql, ref);
        if (!page || page.text !== before.text || page.name !== before.name) return false;
        // The id of the free page is the game's, and every form of that game has it in its key.
        if (kind !== 'notes' && (await isBeingWritten(sql, id))) return false;
        const at = now().toISOString();
        if (name !== undefined && names[kind]) await rename(sql, ref, name);
        const { table, column, id: key } = columns[kind];
        const isNote = kind === 'entry' || kind === 'thought';
        const next = text === undefined ? page.text : isNote ? parseEntryText(text) : tidy(text);
        await sql.run(
          `UPDATE ${table} SET ${column} = ?, updated_at = ?, version = version + 1 WHERE ${key} = ?`,
          next || null,
          at,
          id,
        );
        const after = await readPage(sql, ref);
        if (page.gameId && after && kind !== 'notes' && kind !== 'script') {
          await followRename(sql, page.gameId, page.name, after.name, at);
        }
        await save(sql, [file]);
        return true;
      }),

    /** Makes a page of it, and returns its id. Null when the app can't hold it, such as a very long one. */
    welcome: async (one: Newcomer, fileOf: (page: string) => KeptFile | null): Promise<string | null> => {
      const { entries, people, places, inbox } = repositories;
      const { kind, gameId, name, text } = one;
      try {
        return await db.transaction(async (sql) => {
          let id: string;
          if (kind === 'thought' || gameId === null) id = await inbox.addIn(sql, text);
          else if (kind === 'person') {
            id = await people.addIn(sql, gameId, { ...blankPerson, name, notes: text || null });
          } else if (kind === 'place') {
            id = await places.addIn(sql, gameId, { name, parentId: null, notes: text || null });
          } else id = (await entries.addIn(sql, { ...blankEntry, kind: 'note', gameId, text })).id;
          const page = `${gameId === null ? 'thought' : kind}/${id}`;
          const file = fileOf(page);
          if (file) await save(sql, [file]);
          return page;
        });
      } catch (error) {
        // A game deleted meanwhile says nothing about the file, so that one is tried again later.
        if (error instanceof ValidationError && !(error instanceof GoneError)) return null;
        throw error;
      }
    },
  };
}

export type KeptFileRepository = ReturnType<typeof createKeptFileRepository>;
