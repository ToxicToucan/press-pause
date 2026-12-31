/** What two characters or groups are to each other, and where their cards are on the board. */

import {
  freeSpot,
  parseBoardSpot,
  parseView,
  type Board,
  type BoardSpot,
  type BoardView,
} from '@/domain/world/board';
import {
  parseConnection,
  toCertainty,
  toColor,
  toKind,
  touches,
  type Connection,
  type ConnectionDetails,
} from '@/domain/world/connection';
import { ValidationError } from '@/domain/basics/errors';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider, type Hider } from './hidden';
import { checkPeople } from './people';

type ConnectionRow = {
  id: string;
  game_id: string;
  playthrough_id: string;
  from_id: string;
  to_id: string;
  kind: string;
  label: string | null;
  points: number;
  certainty: string;
  is_over: number;
  color: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

/** One whose end is deleted waits for them to come back. */
const selectConnections = `
  SELECT connections.* FROM connections
  JOIN games ON games.id = connections.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = connections.playthrough_id AND playthroughs.is_current = 1
  JOIN people AS a ON a.id = connections.from_id AND a.deleted_at IS NULL
  JOIN people AS b ON b.id = connections.to_id AND b.deleted_at IS NULL
  WHERE connections.deleted_at IS NULL`;

/** A row as the rest of the app knows it, with the notes that prove it. */
async function toConnection(sql: Sql, row: ConnectionRow): Promise<Connection> {
  const entries = await sql.all<{ entry_id: string }>(
    `SELECT entry_id FROM connection_entries JOIN entries ON entries.id = entry_id AND entries.deleted_at IS NULL
     WHERE connection_id = ? ORDER BY connection_entries.rowid`,
    row.id,
  );
  return {
    id: row.id,
    gameId: row.game_id,
    hidden: [],
    fromId: row.from_id,
    toId: row.to_id,
    kind: toKind(row.kind),
    label: row.label,
    points: row.points === 1,
    certainty: toCertainty(row.certainty),
    isOver: row.is_over === 1,
    color: toColor(row.color),
    notes: row.notes,
    entryIds: entries.map(({ entry_id: id }) => id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** An entry whose people are hidden would say who it is about by being here. */
const keepsQuiet = (hider: Hider, entryId: string) => hider.hides('entry', entryId, 'people');

/** Everything the app can do with connections and the board. */
export function createConnectionRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const read = (sql: Sql, gameId: string) =>
    sql.all<ConnectionRow>(
      `${selectConnections} AND connections.game_id = ? ORDER BY connections.created_at, connections.id`,
      gameId,
    );

  const mustRead = async (sql: Sql, id: string): Promise<ConnectionRow> => {
    const row = await sql.first<ConnectionRow>(`${selectConnections} AND connections.id = ?`, id);
    if (!row) throw new ValidationError('This connection is no longer here.');
    return row;
  };

  const valuesOf = (details: ConnectionDetails) => [
    details.fromId,
    details.toId,
    details.kind,
    details.label,
    details.points ? 1 : 0,
    details.certainty,
    details.isOver ? 1 : 0,
    details.color,
    details.notes,
  ];

  /** Keeps which notes prove a connection. */
  async function saveEntries(sql: Sql, id: string, playthroughId: string, wanted: string[]) {
    // What was deleted keeps its link, so restoring it brings that back too.
    await sql.run(
      `DELETE FROM connection_entries WHERE connection_id = ?
       AND EXISTS (SELECT 1 FROM entries WHERE id = entry_id AND deleted_at IS NULL)`,
      id,
    );
    for (const entryId of wanted) {
      const entry = await sql.first(
        'SELECT 1 FROM entries WHERE id = ? AND playthrough_id = ?',
        entryId,
        playthroughId,
      );
      if (!entry) throw new ValidationError('A note picked here is no longer in this game.');
      await sql.run(
        'INSERT OR IGNORE INTO connection_entries (connection_id, entry_id) VALUES (?, ?)',
        id,
        entryId,
      );
    }
  }

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE connections SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  /** Each playthrough has one board for now, made when something first goes on it. */
  async function ensureBoard(sql: Sql, gameId: string): Promise<string> {
    const { id: playthroughId } = await ensurePlaythrough(sql, gameId, tools);
    const found = await sql.first<{ id: string }>(
      'SELECT id FROM boards WHERE playthrough_id = ? ORDER BY created_at LIMIT 1',
      playthroughId,
    );
    if (found) return found.id;
    // The same on every device, for the same reason as the first playthrough.
    const id = `board-${playthroughId}`;
    const at = now().toISOString();
    await sql.run(
      'INSERT INTO boards (id, game_id, playthrough_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      id,
      gameId,
      playthroughId,
      at,
      at,
    );
    return id;
  }

  const readCards = (sql: Sql, boardId: string) =>
    sql.all<{ personId: string; x: number; y: number }>(
      `SELECT person_id AS personId, x, y FROM board_cards
       JOIN people ON people.id = person_id AND people.deleted_at IS NULL
       WHERE board_id = ? AND board_cards.deleted_at IS NULL ORDER BY board_cards.updated_at, board_cards.rowid`,
      boardId,
    );

  /** `at` null picks a free spot around `near`. Returns true when the card wasn't there. */
  async function putCard(
    sql: Sql,
    boardId: string,
    personId: string,
    at: BoardSpot | null,
    near: BoardSpot,
  ): Promise<boolean> {
    const cards = await readCards(sql, boardId);
    const isThere = cards.some((card) => card.personId === personId);
    if (isThere && !at) return false;
    const { x, y } = at ? parseBoardSpot(at) : freeSpot(cards, near);
    const time = now().toISOString();
    await sql.run(
      `INSERT INTO board_cards (board_id, person_id, x, y, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
       ON CONFLICT (board_id, person_id) DO UPDATE SET x = ?3, y = ?4, updated_at = ?5, deleted_at = NULL`,
      boardId,
      personId,
      x,
      y,
      time,
    );
    return !isThere;
  }

  return {
    /**
     * Every connection of this playthrough, oldest first. One that is wholly hidden has
     * no ends. Someone whose connections are hidden has none here, whoever is on the
     * other end, unless the player asked to see `opened`.
     */
    list: (gameId: string, opened?: string): Promise<Connection[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        const quiet = (id: string) => id !== opened && hider.hides('person', id, 'connections');
        const shown: Connection[] = [];
        for (const row of await read(sql, gameId)) {
          if (quiet(row.from_id) || quiet(row.to_id)) continue;
          const connection = hider('connection', await toConnection(sql, row));
          const entryIds = connection.entryIds.filter((id) => !keepsQuiet(hider, id));
          shown.push({ ...connection, entryIds });
        }
        return shown;
      }),

    /** With its hidden parts, once the player asks to see them. */
    reveal: (id: string): Promise<Connection | null> =>
      db.read(async (sql) => {
        const row = await sql.first<ConnectionRow>(`${selectConnections} AND connections.id = ?`, id);
        return row ? toConnection(sql, row) : null;
      }),

    /** Puts both ends on the board too, if they weren't. `added` is who that was, for undo. */
    add: (gameId: string, input: ConnectionDetails): Promise<{ id: string; added: string[] }> =>
      db.transaction(async (sql) => {
        const details = parseConnection(input);
        await checkPeople(sql, gameId, [details.fromId, details.toId]);
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO connections
             (from_id, to_id, kind, label, points, certainty, is_over, color, notes,
              id, game_id, playthrough_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ...valuesOf(details),
          id,
          gameId,
          playthrough.id,
          at,
          at,
        );
        await saveEntries(sql, id, playthrough.id, details.entryIds);
        const boardId = await ensureBoard(sql, gameId);
        const added: string[] = [];
        for (const personId of [details.fromId, details.toId]) {
          const cards = await readCards(sql, boardId);
          const near = cards.find((card) => touches(details, card.personId)) ?? { x: 0, y: 0 };
          if (await putCard(sql, boardId, personId, null, near)) added.push(personId);
        }
        return { id, added };
      }),

    /** Returns what it was, for undo. */
    edit: (id: string, input: ConnectionDetails): Promise<ConnectionDetails> =>
      db.transaction(async (sql) => {
        const details = parseConnection(input);
        const row = await mustRead(sql, id);
        const before = await toConnection(sql, row);
        await checkPeople(sql, row.game_id, [details.fromId, details.toId]);
        // The form never saw these, so leaving them out was not the player's choice.
        const hider = await readHider(sql, row.game_id);
        const unseen = before.entryIds.filter((entryId) => keepsQuiet(hider, entryId));
        await sql.run(
          `UPDATE connections SET from_id = ?, to_id = ?, kind = ?, label = ?, points = ?, certainty = ?,
             is_over = ?, color = ?, notes = ?, updated_at = ?, version = version + 1
           WHERE id = ?`,
          ...valuesOf(details),
          now().toISOString(),
          id,
        );
        await saveEntries(sql, id, row.playthrough_id, [...new Set([...details.entryIds, ...unseen])]);
        return before;
      }),

    /** Only the string goes. The people, and the notes that show it, stay. */
    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),

    board: (gameId: string): Promise<Board> =>
      db.read(async (sql) => {
        const board = await sql.first<{
          id: string;
          x: number;
          y: number;
          zoom: number | null;
        }>(
          `SELECT boards.id, boards.x, boards.y, boards.zoom FROM boards
           JOIN games ON games.id = boards.game_id AND games.deleted_at IS NULL
           JOIN playthroughs ON playthroughs.id = boards.playthrough_id AND playthroughs.is_current = 1
           WHERE boards.game_id = ? ORDER BY boards.created_at LIMIT 1`,
          gameId,
        );
        if (!board) return { cards: [], view: null };
        const { id, x, y, zoom } = board;
        return {
          cards: await readCards(sql, id),
          view: zoom === null ? null : { x, y, zoom },
        };
      }),

    /** Puts cards on the board, each on the free spot nearest to `near`. Returns who wasn't there yet. */
    addCards: (gameId: string, personIds: string[], near: BoardSpot): Promise<string[]> =>
      db.transaction(async (sql) => {
        await checkPeople(sql, gameId, personIds);
        const boardId = await ensureBoard(sql, gameId);
        const added: string[] = [];
        for (const personId of personIds) {
          if (await putCard(sql, boardId, personId, null, near)) added.push(personId);
        }
        return added;
      }),

    moveCard: (gameId: string, personId: string, to: BoardSpot): Promise<void> =>
      db.transaction(async (sql) => {
        await checkPeople(sql, gameId, [personId]);
        await putCard(sql, await ensureBoard(sql, gameId), personId, to, to);
      }),

    /** The character, and every connection, stay in the journal. */
    removeCards: (gameId: string, personIds: string[]): Promise<void> =>
      db.transaction(async (sql) => {
        const boardId = await ensureBoard(sql, gameId);
        const at = now().toISOString();
        for (const personId of personIds) {
          await sql.run(
            'UPDATE board_cards SET deleted_at = ?, updated_at = ? WHERE board_id = ? AND person_id = ?',
            at,
            at,
            boardId,
            personId,
          );
        }
      }),

    /** Where the board opens next time. Saved while it moves, so no screen hears of it. */
    setView: (gameId: string, view: BoardView): Promise<void> =>
      db.quietTransaction(async (sql) => {
        const { x, y, zoom } = parseView(view);
        await sql.run(
          'UPDATE boards SET x = ?, y = ?, zoom = ?, updated_at = ? WHERE id = ?',
          x,
          y,
          zoom,
          now().toISOString(),
          await ensureBoard(sql, gameId),
        );
      }),
  };
}

export type ConnectionRepository = ReturnType<typeof createConnectionRepository>;
