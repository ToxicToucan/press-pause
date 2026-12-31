/** Characters and groups, and who belongs to which. */

import { ValidationError } from '@/domain/basics/errors';
import { parsePersonDetails, readList, type Person, type PersonDetails } from '@/domain/world/person';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider } from './hidden';
import { resolvePlace } from './places';
import { followRename } from './text-links';

type PersonRow = {
  id: string;
  game_id: string;
  kind: string;
  name: string;
  official_name: string | null;
  aliases: string;
  description: string | null;
  affiliation: string | null;
  status: string | null;
  first_met: string | null;
  last_seen: string | null;
  place_id: string | null;
  notes: string | null;
  portrait: string | null;
  created_at: string;
  updated_at: string;
};

/** Everyone in the current playthrough. */
async function readPeople(sql: Sql, gameId: string): Promise<Person[]> {
  const rows = await sql.all<PersonRow>(
    `SELECT people.* FROM people
     JOIN games ON games.id = people.game_id AND games.deleted_at IS NULL
     JOIN playthroughs ON playthroughs.id = people.playthrough_id AND playthroughs.is_current = 1
     WHERE people.deleted_at IS NULL AND people.game_id = ? ORDER BY people.name COLLATE NOCASE, people.id`,
    gameId,
  );
  // Who is in which group, also who left. Reading them all at once is quicker than asking for each person.
  const memberships = await sql.all<{ group_id: string; person_id: string; left_at: string | null }>(
    `SELECT memberships.group_id, memberships.person_id, memberships.left_at FROM memberships
     JOIN people ON people.id = memberships.group_id AND people.deleted_at IS NULL
     WHERE people.game_id = ? ORDER BY memberships.joined_at`,
    gameId,
  );
  return rows.map((row) => {
    const mine = memberships.filter(({ person_id: id }) => id === row.id);
    const groupIds = mine.filter(({ left_at: left }) => !left).map(({ group_id: id }) => id);
    // Someone can leave a group and join it again. Then they are a member, and not a former one as well.
    const former = mine.filter(({ left_at: left }) => left).map(({ group_id: id }) => id);
    return {
      id: row.id,
      gameId: row.game_id,
      hidden: [],
      portrait: row.portrait,
      kind: row.kind === 'group' ? 'group' : 'person',
      name: row.name,
      officialName: row.official_name,
      aliases: readList(row.aliases),
      description: row.description,
      affiliation: row.affiliation,
      status: row.status,
      firstMet: row.first_met,
      lastSeen: row.last_seen,
      placeId: row.place_id,
      notes: row.notes,
      groupIds,
      formerGroupIds: [...new Set(former)].filter((id) => !groupIds.includes(id)),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

/** Refuses anyone from another game or playthrough. */
export async function checkPeople(sql: Sql, gameId: string, ids: string[]): Promise<void> {
  const known = new Set((await readPeople(sql, gameId)).map(({ id }) => id));
  if (!ids.every((id) => known.has(id)))
    throw new ValidationError('Someone picked here is no longer in this game.');
}

/** `place` is what was typed, when `placeId` isn't set. */
type PersonInput = PersonDetails & { place?: string | null };

/** Everything the app can do with characters and groups. */
export function createPersonRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  /** Makes the groups of someone the ones on the form. */
  async function saveGroups(sql: Sql, gameId: string, id: string, wanted: string[]) {
    const groups = new Set(
      (await readPeople(sql, gameId)).filter(({ kind }) => kind === 'group').map((group) => group.id),
    );
    if (!wanted.every((groupId) => groups.has(groupId) && groupId !== id)) {
      throw new ValidationError('That group is no longer in this game.');
    }
    const at = now().toISOString();
    const current = await sql.all<{ id: string; group_id: string }>(
      'SELECT id, group_id FROM memberships WHERE person_id = ? AND left_at IS NULL',
      id,
    );
    // Leaving closes the membership instead of erasing that they were ever in it.
    for (const membership of current) {
      if (groups.has(membership.group_id) && !wanted.includes(membership.group_id)) {
        await sql.run('UPDATE memberships SET left_at = ? WHERE id = ?', at, membership.id);
      }
    }
    for (const groupId of wanted) {
      if (current.some((membership) => membership.group_id === groupId)) continue;
      await sql.run(
        'INSERT INTO memberships (id, group_id, person_id, joined_at) VALUES (?, ?, ?, ?)',
        newId(),
        groupId,
        id,
        at,
      );
    }
  }

  const valuesOf = (details: PersonDetails, placeId: string | null) => [
    details.kind,
    details.name,
    details.officialName,
    JSON.stringify(details.aliases),
    details.description,
    details.affiliation,
    details.status,
    details.firstMet,
    details.lastSeen,
    placeId,
    details.notes,
  ];

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE people SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  /** Adds someone, and their place when it is new. */
  async function insert(sql: Sql, gameId: string, input: PersonInput): Promise<string> {
    const details = parsePersonDetails(input);
    const playthrough = await ensurePlaythrough(sql, gameId, tools);
    const owner = { gameId, playthroughId: playthrough.id };
    const placeId = await resolvePlace(sql, tools, owner, {
      placeId: details.placeId,
      place: input.place ?? null,
    });
    const id = newId();
    const at = now().toISOString();
    await sql.run(
      `INSERT INTO people
         (kind, name, official_name, aliases, description, affiliation, status, first_met, last_seen,
          place_id, notes, id, game_id, playthrough_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...valuesOf(details, placeId),
      id,
      gameId,
      playthrough.id,
      at,
      at,
    );
    await saveGroups(sql, gameId, id, details.groupIds);
    return id;
  }

  return {
    list: (gameId: string): Promise<Person[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        return (await readPeople(sql, gameId))
          .map((person) => hider('person', person))
          .sort((a, b) => a.name.localeCompare(b.name));
      }),

    /** With their hidden parts, once the player asks to see them. */
    reveal: (gameId: string, id: string): Promise<Person | null> =>
      db.read(async (sql) => (await readPeople(sql, gameId)).find((person) => person.id === id) ?? null),

    /** For adding someone as part of a larger save. */
    addIn: insert,
    add: (gameId: string, input: PersonInput): Promise<string> =>
      db.transaction((sql) => insert(sql, gameId, input)),

    edit: (gameId: string, id: string, input: PersonInput): Promise<void> =>
      db.transaction(async (sql) => {
        const details = parsePersonDetails(input);
        await checkPeople(sql, gameId, [id]);
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const owner = { gameId, playthroughId: playthrough.id };
        const before = await sql.first<{ place_id: string | null; name: string }>(
          'SELECT place_id, name FROM people WHERE id = ?',
          id,
        );
        const placeId = await resolvePlace(
          sql,
          tools,
          owner,
          { placeId: details.placeId, place: input.place ?? null },
          before?.place_id,
        );
        await sql.run(
          `UPDATE people SET kind = ?, name = ?, official_name = ?, aliases = ?, description = ?,
             affiliation = ?, status = ?, first_met = ?, last_seen = ?, place_id = ?, notes = ?,
             updated_at = ?, version = version + 1
           WHERE id = ?`,
          ...valuesOf(details, placeId),
          now().toISOString(),
          id,
        );
        await followRename(sql, gameId, before?.name ?? '', details.name, now().toISOString());
        await saveGroups(sql, gameId, id, details.groupIds);
      }),

    /** A picture code, or null for none. Returns the one before, for undo. */
    setPortrait: (id: string, code: string | null): Promise<string | null> =>
      db.transaction(async (sql) => {
        const before = await sql.first<{ portrait: string | null }>(
          'SELECT portrait FROM people WHERE id = ?',
          id,
        );
        await sql.run(
          'UPDATE people SET portrait = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          code,
          now().toISOString(),
          id,
        );
        return before?.portrait ?? null;
      }),

    /** Their goals and notes stay in the journal. */
    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type PersonRepository = ReturnType<typeof createPersonRepository>;
