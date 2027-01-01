/**
 * Gathers everything that can be found by searching. src/domain/journal/search.ts then looks for
 * the words in it.
 */

import { nameWhenHidden, type HideableKind } from '@/domain/journal/hidden';
import { siteOf } from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { readList } from '@/domain/world/person';
import { placePath, type Place } from '@/domain/world/place';
import type { SearchRecord } from '@/domain/journal/search';

import type { Database, Sql } from './database';
import { inCurrentRun } from './run-sql';
import { readHider } from './hidden';
import { shownPart } from './scripts';

type Texts = Record<string, string | null>;

/** Only what is showing in the journal: nothing deleted, and nothing from an earlier playthrough. */
const inPlay = (table: string) => `
  JOIN games ON games.id = ${table}.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = ${table}.playthrough_id AND playthroughs.is_current = 1
  WHERE ${table}.deleted_at IS NULL`;

/** The part each column belongs to, for leaving out what the player hid. */
const partOf: Partial<Record<SearchRecord['kind'], Record<string, string>>> = {
  entry: {
    title: 'text',
    aliases: 'text',
    original_text: 'text',
    details: 'details',
    needs: 'needs',
    clues: 'clues',
    solution: 'solution',
    place_id: 'place',
  },
  person: {
    title: 'name',
    official_name: 'name',
    aliases: 'name',
    description: 'description',
    affiliation: 'affiliation',
    status: 'status',
    first_met: 'met',
    last_seen: 'met',
    notes: 'notes',
    place_id: 'place',
  },
  session: {
    place: 'place',
    next_step: 'nextStep',
    doing: 'doing',
    accomplished: 'accomplished',
    notes: 'notes',
    save_slot: 'saveSlot',
  },
  map: { title: 'name', text: 'name', needs: 'name' },
  connection: { title: 'label', notes: 'notes' },
  achievement: { title: 'title', notes: 'notes' },
  event: { title: 'title', story_date: 'date', notes: 'notes' },
  link: { url: 'url', title: 'label' },
};

/** What is written on a map, and what its doors need. */
const mapWords = (what: 'text' | 'needs') =>
  `(SELECT group_concat(json_extract(value, '$.${what}'), ' ') FROM json_each(maps.drawing, '$.shapes')) AS ${what}`;

/** Reads everything that can be found, one kind after another, without its hidden parts. */
async function readRecords(sql: Sql): Promise<SearchRecord[]> {
  const hider = await readHider(sql);
  const found = await sql.all<Omit<Place, 'hidden' | 'aliases'> & { aliases: string }>(
    `SELECT places.id, places.game_id AS gameId, places.name, places.aliases, places.parent_id AS parentId, places.notes,
       places.created_at AS createdAt, places.updated_at AS updatedAt
     FROM places ${inPlay('places')}`,
  );
  const places = found.map((place) =>
    hider('place', { ...place, aliases: readList(place.aliases), hidden: [] }),
  );
  const ofGame = new Map<string, Place[]>();
  for (const place of places) {
    const list = ofGame.get(place.gameId);
    if (list) list.push(place);
    else ofGame.set(place.gameId, [place]);
  }
  const paths = new Map<string, string | null>();
  /** Thousands of notes can be about the same few places. */
  const pathOf = (id: string | null | undefined, gameId: string | null) => {
    if (!id || !gameId) return null;
    if (!paths.has(id)) paths.set(id, placePath(id, ofGame.get(gameId) ?? []));
    return paths.get(id) ?? null;
  };
  const records: SearchRecord[] = places.map((place) => ({
    kind: 'place',
    id: place.id,
    gameId: place.gameId,
    title: pathOf(place.id, place.gameId) ?? place.name,
    texts: [...place.aliases, place.notes],
    at: place.updatedAt,
  }));

  /** The other places a note is about, by the note. */
  const elsewhere = new Map<string, string[]>();
  for (const link of await sql.all<{ entry_id: string; place_id: string }>('SELECT * FROM entry_places')) {
    elsewhere.set(link.entry_id, [...(elsewhere.get(link.entry_id) ?? []), link.place_id]);
  }
  /** Not found at all, because finding it would say that it is there. */
  const isQuiet = ({ id, from_id: from, to_id: to }: Texts) =>
    hider.hides('connection', id!, 'all') ||
    [from, to].some((end) => hider.hides('person', end!, 'connections'));
  /** Adds all rows of a query. Every column with a name of its own is searched. */
  const add = async (kind: SearchRecord['kind'], query: string) => {
    for (const row of await sql.all<Texts>(query)) {
      const id = row.id!;
      if (kind === 'connection' && isQuiet(row)) continue;
      if (kind === 'photo' && ['picture', 'description'].some((part) => hider.hides('photo', id, part)))
        continue;
      delete row.from_id;
      delete row.to_id;
      if (row.list && hider.hides('entry', row.list, 'steps')) continue;
      for (const [column, part] of Object.entries(partOf[kind] ?? {})) {
        if (hider.hides(kind as HideableKind, id, part)) row[column] = null;
      }
      const {
        id: _,
        game_id: gameId,
        title,
        at,
        place_id: placeId,
        what,
        label,
        list: __,
        is_guide: isGuide,
        ...texts
      } = row;
      // What stands for the file of a PDF is no words, and short ones would be found in it by chance.
      if (kind === 'link' && texts.url && pdfIn(texts.url)) texts.url = 'PDF';
      const words = Object.values(texts);
      records.push({
        kind,
        id,
        gameId,
        title:
          title ??
          (kind === 'session' ? words.find(Boolean) : null) ??
          (kind === 'link' && row.url && !hider.hides('link', id, 'label') ? siteOf(row.url) : null) ??
          nameWhenHidden((what ?? kind) as Parameters<typeof nameWhenHidden>[0], label ?? null),
        at: at!,
        texts: [
          ...words,
          pathOf(placeId, gameId),
          ...(kind === 'entry' && !hider.hides('entry', id, 'place')
            ? (elsewhere.get(id) ?? []).map((other) => pathOf(other, gameId))
            : []),
        ],
        ...(row.list && { isStep: true }),
        ...(isGuide && { isGuide: true }),
      });
    }
  };
  const label = (kind: string, table: string) =>
    `(SELECT label FROM hidden_parts WHERE record = '${kind}' AND record_id = ${table}.id) AS label`;

  await add(
    'game',
    `SELECT games.id, games.id AS game_id, games.title, games.updated_at AS at, games.official_title, games.developer, games.publisher,
       library_entries.review, library_entries.notes, library_entries.controls,
       (SELECT group_concat(coalesce(platform, '') || ' ' || coalesce(region, '') || ' ' || coalesce(store, ''), ' ')
        FROM editions WHERE game_id = games.id AND deleted_at IS NULL) AS copies
     FROM games JOIN library_entries ON library_entries.game_id = games.id
     WHERE games.deleted_at IS NULL`,
  );
  await add(
    'entry',
    `SELECT entries.id, entries.game_id, entries.text AS title, entries.updated_at AS at, entries.place_id,
       entries.original_text, entries.aliases, entries.details, entries.needs, entries.solution,
       (SELECT group_concat(json_extract(value, '$.text'), ' ') FROM json_each(entries.clues)) AS clues, entries.kind AS what, entries.parent_id AS list, ${label('entry', 'entries')}
     FROM entries ${inPlay('entries')} AND NOT EXISTS (
       SELECT 1 FROM entries AS list WHERE list.id = entries.parent_id AND list.deleted_at IS NOT NULL
     )`,
  );
  await add(
    'person',
    `SELECT people.id, people.game_id, people.name AS title, people.updated_at AS at, people.place_id,
       people.official_name, people.aliases, people.description, people.affiliation, people.status,
       people.first_met, people.last_seen, people.notes, people.kind AS what, ${label('person', 'people')}
     FROM people ${inPlay('people')}`,
  );
  await add(
    'session',
    `SELECT sessions.id, sessions.game_id, NULL AS title, ${label('session', 'sessions')}, sessions.played_at AS at, sessions.place, sessions.next_step, sessions.doing, sessions.accomplished,
       sessions.notes, sessions.save_slot
     FROM sessions ${inPlay('sessions')}`,
  );
  await add(
    'map',
    `SELECT maps.id, maps.game_id, maps.name AS title, ${label('map', 'maps')}, maps.updated_at AS at, ${mapWords('text')}, ${mapWords('needs')}
     FROM maps ${inPlay('maps')}`,
  );
  // Only what the player wrote. "Ally" by itself would find half of them.
  await add(
    'connection',
    `SELECT connections.id, connections.game_id, coalesce(connections.label, 'Connection') AS title, connections.notes,
       connections.from_id, connections.to_id, ${label('connection', 'connections')},
       connections.updated_at AS at
     FROM connections ${inPlay('connections')}
       AND (connections.label IS NOT NULL OR connections.notes IS NOT NULL)
       AND NOT EXISTS (
         SELECT 1 FROM people WHERE id IN (connections.from_id, connections.to_id) AND deleted_at IS NOT NULL
       )`,
  );
  await add(
    'achievement',
    `SELECT achievements.id, achievements.game_id, achievements.title, ${label('achievement', 'achievements')},
       achievements.updated_at AS at, achievements.notes
     FROM achievements ${inPlay('achievements')}`,
  );
  // Only those with words. Without them there is nothing to find one by.
  await add(
    'photo',
    `SELECT photos.id, photos.game_id, photos.description AS title,
       photos.updated_at AS at
     FROM photos JOIN games ON games.id = photos.game_id AND games.deleted_at IS NULL
     WHERE photos.deleted_at IS NULL AND photos.description IS NOT NULL AND ${inCurrentRun('photos')}`,
  );
  await add(
    'event',
    `SELECT events.id, events.game_id, events.title, ${label('event', 'events')},
       events.updated_at AS at, events.story_date, events.notes
     FROM events ${inPlay('events')}`,
  );
  await add(
    'review',
    `SELECT reviews.id, reviews.game_id, reviews.text AS title, reviews.updated_at AS at
     FROM reviews ${inPlay('reviews')}`,
  );
  await add(
    'script',
    `SELECT script_parts.id, script_parts.game_id, script_parts.title, script_parts.updated_at AS at,
       script_parts.text
     FROM script_parts JOIN games ON games.id = script_parts.game_id AND games.deleted_at IS NULL
     WHERE ${shownPart}`,
  );
  await add(
    'link',
    `SELECT links.id, links.game_id, links.label AS title, ${label('link', 'links')}, links.updated_at AS at, links.url,
       links.kind = 'guide' AS is_guide
     FROM links JOIN games ON games.id = links.game_id AND games.deleted_at IS NULL
     WHERE links.deleted_at IS NULL AND ${inCurrentRun('links')}`,
  );
  await add(
    'collection',
    'SELECT id, NULL AS game_id, name AS title, updated_at AS at FROM collections WHERE deleted_at IS NULL',
  );
  await add(
    'thought',
    `SELECT id, NULL AS game_id, text AS title, created_at AS at FROM thoughts
     WHERE deleted_at IS NULL AND entry_id IS NULL`,
  );
  return records;
}

export const createSearchRepository = (db: Database) => ({
  /** Everything that can be found. Matching happens in src/domain/journal/search.ts, on the phone. */
  records: (): Promise<SearchRecord[]> => db.read(readRecords),
});

export type SearchRepository = ReturnType<typeof createSearchRepository>;
