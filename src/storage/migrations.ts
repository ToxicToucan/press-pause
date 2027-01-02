/**
 * How the database came to be what it is. Each entry changes it by one step, and a phone runs those
 * it hasn't had yet, in order. A step that has shipped never changes again, because phones have run
 * it already. To change the tables, add a new step at the end.
 */

import { NewerJournalError } from '@/domain/basics/errors';

import type { Database, Sql } from './database';

/**
 * Goals used to belong to one session. Those of an open one stay, and what is left of the last one that
 * had any, which the app offered again. All of them were to-dos already, so nothing goes missing.
 */
export const goalsFromSittings = `
  UPDATE entries SET goal_at = (
    SELECT max(sittings.started_at) FROM sitting_goals JOIN sittings ON sittings.id = sitting_goals.sitting_id
    WHERE sitting_goals.entry_id = entries.id
  )
  WHERE kind = 'todo' AND EXISTS (
    SELECT 1 FROM sitting_goals JOIN sittings ON sittings.id = sitting_goals.sitting_id
    WHERE sitting_goals.entry_id = entries.id
      AND (sittings.ended_at IS NULL OR entries.done_at IS NULL)
      AND NOT EXISTS (
        SELECT 1 FROM sittings AS later WHERE later.playthrough_id = sittings.playthrough_id
          AND sittings.ended_at IS NOT NULL
          AND (later.ended_at IS NULL OR later.ended_at > sittings.ended_at)
          AND EXISTS (SELECT 1 FROM sitting_goals AS other WHERE other.sitting_id = later.id)
      )
  );
`;

/**
 * Before format 9 the timer had no sessions around it. One that is on, or was
 * paused in the last four hours, becomes an open session with its short breaks.
 */
export const sittingsFromPlays = `
  INSERT INTO sittings (id, game_id, playthrough_id, started_at, created_at, updated_at)
    SELECT 'sitting-' || id, game_id, playthrough_id, started_at, started_at, started_at
    FROM (
      SELECT *, max(started_at) FROM plays
      WHERE session_id IS NULL AND deleted_at IS NULL GROUP BY game_id
    )
    WHERE ended_at IS NULL OR julianday('now') - julianday(ended_at) < 4.0 / 24;
  UPDATE plays SET sitting_id = (SELECT id FROM sittings WHERE sittings.game_id = plays.game_id)
    WHERE session_id IS NULL AND deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM sittings WHERE sittings.game_id = plays.game_id AND (
        plays.ended_at IS NULL OR julianday(plays.ended_at) > julianday(sittings.started_at) - 4.0 / 24
      )
    );
`;

/**
 * Turns place text typed before places existed into places. Also run after
 * restoring a backup that old.
 */
export const placesFromText = `
  INSERT INTO places (id, game_id, playthrough_id, name, created_at, updated_at)
    SELECT lower(hex(randomblob(16))), game_id, playthrough_id, trim(place), min(created_at), min(created_at)
    FROM entries WHERE place_id IS NULL AND trim(place) <> ''
    GROUP BY playthrough_id, lower(trim(place));
  UPDATE entries SET place_id = (
    SELECT places.id FROM places
    WHERE places.playthrough_id = entries.playthrough_id AND lower(places.name) = lower(trim(entries.place))
  ) WHERE place_id IS NULL AND trim(place) <> '';
`;

/**
 * Photos and links used to belong to a game alone. Each goes to the playthrough
 * the game is on, or stays without one until the game has its first. Also run
 * after restoring a backup from before that, and when a first playthrough starts.
 */
export const photosAndLinksToRuns = ['photos', 'links']
  .map(
    (table) => `
  UPDATE ${table} SET playthrough_id = (
    SELECT id FROM playthroughs
    WHERE playthroughs.game_id = ${table}.game_id AND is_current = 1 AND deleted_at IS NULL
  ) WHERE playthrough_id IS NULL;`,
  )
  .join('');

/**
 * The newest change of each game was all that was kept before format 25. For Playing it can be the day
 * of something else. Also run after restoring a backup from before that.
 */
export const changesFromStates = `
  INSERT INTO state_changes (id, game_id, playthrough_id, state, source, changed_at)
    SELECT 'before-' || game_id, game_id, (
      SELECT id FROM playthroughs
      WHERE playthroughs.game_id = library_entries.game_id AND is_current = 1 AND deleted_at IS NULL
    ), play_state, 'before', state_changed_at
    FROM library_entries WHERE state_changed_at IS NOT NULL AND play_state <> 'notStarted';
`;

/**
 * Remembers every playthrough that is beaten now as a finished game. Also run after restoring a backup
 * from before that was kept. Without a change of play state made here, nobody knows when it was.
 */
export const finishesFromStates = `
  INSERT INTO finishes (id, of_game, of_run, kind, finished_at)
    SELECT lower(hex(randomblob(16))), run.game_id, run.id, CASE WHEN EXISTS (
        SELECT 1 FROM state_changes WHERE game_id = run.game_id AND playthrough_id IS run.id
          AND state = 'beaten' AND was <> 'notStarted' AND source IN ('hand', 'session')
      ) THEN 'played' ELSE 'before' END, run.at
    FROM (
      SELECT library_entries.game_id, playthroughs.id, library_entries.updated_at AS at
        FROM library_entries LEFT JOIN playthroughs
          ON playthroughs.game_id = library_entries.game_id AND is_current = 1 AND playthroughs.deleted_at IS NULL
        WHERE library_entries.play_state = 'beaten'
      UNION ALL
      SELECT game_id, id, updated_at FROM playthroughs
        WHERE is_current = 0 AND play_state = 'beaten' AND deleted_at IS NULL
    ) AS run
    JOIN games ON games.id = run.game_id AND games.deleted_at IS NULL
    WHERE run.game_id NOT IN (SELECT value FROM settings WHERE key = 'sampleGame');
`;

/**
 * Position in this list is the schema version, starting at 1.
 * Never edit or reorder a migration that has been on a phone. Add a new one.
 */
export const migrations: readonly string[] = [
  // 1: games
  `
  CREATE TABLE games (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;
  CREATE INDEX games_by_created ON games (created_at DESC, id);
  `,

  // 2: a game can have several editions, and each playthrough belongs to one.
  // The two-column foreign key stops a playthrough from pointing at another
  // game's edition. At most one playthrough per game is current.
  `
  CREATE TABLE editions (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    UNIQUE (id, game_id)
  ) STRICT;
  CREATE INDEX editions_by_game ON editions (game_id, created_at);

  CREATE TABLE playthroughs (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    edition_id TEXT NOT NULL,
    is_current INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1)),
    started_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (edition_id, game_id) REFERENCES editions (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX playthroughs_by_game ON playthroughs (game_id, created_at);
  CREATE UNIQUE INDEX one_current_playthrough ON playthroughs (game_id)
    WHERE is_current = 1 AND deleted_at IS NULL;

  INSERT INTO editions (id, game_id, created_at, updated_at)
    SELECT lower(hex(randomblob(16))), id, created_at, updated_at FROM games;
  `,

  // 3: preferences, such as the chosen theme
  `
  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  `,

  // 4: details of an edition, and where a game stands in the backlog. The
  // choices are checked in src/domain/games/game.ts, because a CHECK can't be widened
  // later without rebuilding the table.
  `
  ALTER TABLE games ADD COLUMN official_title TEXT;
  ALTER TABLE games ADD COLUMN genre TEXT;
  ALTER TABLE games ADD COLUMN cover TEXT;
  ALTER TABLE editions ADD COLUMN platform TEXT;
  ALTER TABLE editions ADD COLUMN region TEXT;
  ALTER TABLE editions ADD COLUMN release_year INTEGER;
  ALTER TABLE editions ADD COLUMN ownership TEXT;

  CREATE TABLE library_entries (
    game_id TEXT PRIMARY KEY NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    play_state TEXT NOT NULL DEFAULT 'notStarted',
    wants_to_play INTEGER NOT NULL DEFAULT 0 CHECK (wants_to_play IN (0, 1)),
    wants_to_buy INTEGER NOT NULL DEFAULT 0 CHECK (wants_to_buy IN (0, 1)),
    favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0, 1)),
    archived_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1
  ) STRICT;

  INSERT INTO library_entries (game_id, created_at, updated_at)
    SELECT id, created_at, updated_at FROM games;
  `,

  // 5: notes, to-dos and discoveries. The two-column foreign key stops an entry
  // from pointing at another game's playthrough. original_text never changes.
  `
  CREATE UNIQUE INDEX playthroughs_with_game ON playthroughs (id, game_id);

  CREATE TABLE entries (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    original_text TEXT NOT NULL,
    details TEXT,
    place TEXT,
    discovery_type TEXT,
    needs_return INTEGER NOT NULL DEFAULT 0 CHECK (needs_return IN (0, 1)),
    pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
    source_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    done_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX entries_by_playthrough ON entries (playthrough_id, created_at DESC);
  CREATE INDEX entries_by_source ON entries (source_id);
  `,

  // 6: stopping points, and drafts of anything half written.
  `
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    place TEXT,
    doing TEXT,
    next_step TEXT,
    accomplished TEXT,
    notes TEXT,
    played_at TEXT NOT NULL,
    minutes INTEGER CHECK (minutes > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX sessions_by_playthrough ON sessions (playthrough_id, played_at DESC);

  CREATE TABLE drafts (
    key TEXT PRIMARY KEY NOT NULL,
    body TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  `,

  // 7: places, people and counters. A goal shared by two people is one entry
  // with two links. entries.place keeps what was first typed, place_id decides.
  `
  CREATE TABLE places (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    parent_id TEXT REFERENCES places (id) ON DELETE RESTRICT CHECK (parent_id <> id),
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX places_by_playthrough ON places (playthrough_id);
  CREATE INDEX places_by_parent ON places (parent_id);

  CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    official_name TEXT,
    aliases TEXT NOT NULL DEFAULT '[]',
    description TEXT,
    affiliation TEXT,
    status TEXT,
    first_met TEXT,
    last_seen TEXT,
    place_id TEXT REFERENCES places (id) ON DELETE RESTRICT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX people_by_playthrough ON people (playthrough_id);
  CREATE INDEX people_by_place ON people (place_id);

  CREATE TABLE memberships (
    id TEXT PRIMARY KEY NOT NULL,
    group_id TEXT NOT NULL REFERENCES people (id) ON DELETE RESTRICT,
    person_id TEXT NOT NULL REFERENCES people (id) ON DELETE RESTRICT CHECK (person_id <> group_id),
    joined_at TEXT NOT NULL,
    left_at TEXT
  ) STRICT;
  CREATE UNIQUE INDEX current_memberships ON memberships (group_id, person_id) WHERE left_at IS NULL;
  CREATE INDEX memberships_by_person ON memberships (person_id);

  CREATE TABLE entry_people (
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    person_id TEXT NOT NULL REFERENCES people (id) ON DELETE RESTRICT,
    PRIMARY KEY (entry_id, person_id)
  ) STRICT;
  CREATE INDEX entry_people_by_person ON entry_people (person_id);

  ALTER TABLE entries ADD COLUMN place_id TEXT REFERENCES places (id) ON DELETE RESTRICT;
  ALTER TABLE entries ADD COLUMN count INTEGER CHECK (count >= 0);
  ALTER TABLE entries ADD COLUMN target INTEGER CHECK (target > 0);
  ALTER TABLE entries ADD COLUMN step INTEGER NOT NULL DEFAULT 1 CHECK (step > 0);
  ALTER TABLE entries ADD COLUMN unit TEXT;
  ALTER TABLE entries ADD COLUMN auto_finish INTEGER NOT NULL DEFAULT 0 CHECK (auto_finish IN (0, 1));
  ALTER TABLE entries ADD COLUMN finished_itself INTEGER NOT NULL DEFAULT 0 CHECK (finished_itself IN (0, 1));
  CREATE INDEX entries_by_place ON entries (place_id);

  -- Percentages in tenths, so 47.3% is 473. Stars in halves, so 4.5 is 9.
  ALTER TABLE library_entries ADD COLUMN story INTEGER CHECK (story BETWEEN 0 AND 1000);
  ALTER TABLE library_entries ADD COLUMN overall INTEGER CHECK (overall BETWEEN 0 AND 1000);
  ALTER TABLE library_entries ADD COLUMN stars INTEGER CHECK (stars BETWEEN 1 AND 10);
  ALTER TABLE library_entries ADD COLUMN review TEXT;
  -- What the player adds to the timed total, such as hours from before the app.
  ALTER TABLE library_entries ADD COLUMN extra_minutes INTEGER NOT NULL DEFAULT 0;

  -- The player's own photos, as JPEG in base64. Kept in here so that a save is
  -- complete or not there at all, and so that every backup has them.
  CREATE TABLE pictures (
    id TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL,
    width INTEGER NOT NULL CHECK (width > 0),
    height INTEGER NOT NULL CHECK (height > 0),
    created_at TEXT NOT NULL
  ) STRICT;

  -- Written like games.cover. Empty means the banner follows the cover.
  ALTER TABLE games ADD COLUMN banner TEXT;

  -- A stretch between Start and Pause. Once a stopping point claims it, the
  -- minutes on that stopping point count instead.
  CREATE TABLE plays (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    session_id TEXT REFERENCES sessions (id) ON DELETE RESTRICT,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    confirmed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX plays_by_game ON plays (game_id, started_at);
  CREATE INDEX plays_by_session ON plays (session_id);
  CREATE UNIQUE INDEX one_running_play ON plays ((1)) WHERE ended_at IS NULL AND deleted_at IS NULL;
  ${placesFromText}
  `,

  `
  -- Which game this is in the lookup, such as igdb:1234.
  ALTER TABLE games ADD COLUMN lookup_id TEXT;

  -- Wikis, guides and videos the player saved. Only the address is kept, never the page.
  CREATE TABLE links (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    -- What it is about. All empty means the whole game.
    person_id TEXT REFERENCES people (id) ON DELETE RESTRICT,
    place_id TEXT REFERENCES places (id) ON DELETE RESTRICT,
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    kind TEXT NOT NULL CHECK (kind IN ('wiki', 'guide', 'video')),
    url TEXT NOT NULL,
    label TEXT,
    language TEXT,
    -- Where a video starts, in seconds.
    start INTEGER CHECK (start > 0),
    -- The wiki that names are looked up in.
    is_main INTEGER NOT NULL DEFAULT 0 CHECK (is_main IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;
  CREATE INDEX links_by_game ON links (game_id, created_at);

  -- A checklist is a to-do whose steps are to-dos of their own, one level deep.
  ALTER TABLE entries ADD COLUMN parent_id TEXT REFERENCES entries (id) ON DELETE RESTRICT;
  ALTER TABLE entries ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
  -- An optional step is listed but doesn't count toward the checklist.
  ALTER TABLE entries ADD COLUMN optional INTEGER NOT NULL DEFAULT 0 CHECK (optional IN (0, 1));
  CREATE INDEX entries_by_parent ON entries (parent_id);

  -- Speaks up once when a count gets this far, and can add a to-do for what comes next.
  CREATE TABLE reminders (
    id TEXT PRIMARY KEY NOT NULL,
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    at_count INTEGER NOT NULL CHECK (at_count > 0),
    text TEXT,
    reached_at TEXT,
    todo_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;
  CREATE INDEX reminders_by_entry ON reminders (entry_id);

  CREATE TABLE collections (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;
  CREATE TABLE collection_games (
    collection_id TEXT NOT NULL REFERENCES collections (id) ON DELETE RESTRICT,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    PRIMARY KEY (collection_id, game_id)
  ) STRICT;
  CREATE INDEX collection_games_by_game ON collection_games (game_id);

  -- Thoughts written down before saying which game they belong to. Moving one makes an entry of it.
  CREATE TABLE thoughts (
    id TEXT PRIMARY KEY NOT NULL,
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;

  -- A photo about a game, or about one person, place or entry in it. Several can share a picture.
  CREATE TABLE photos (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    person_id TEXT REFERENCES people (id) ON DELETE RESTRICT,
    place_id TEXT REFERENCES places (id) ON DELETE RESTRICT,
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    -- Not a foreign key, because cleaning up drops the picture and keeps the row.
    picture_id TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;
  CREATE INDEX photos_by_game ON photos (game_id, created_at);
  ALTER TABLE people ADD COLUMN portrait TEXT;

  -- Lower comes first in Up Next. Null means it isn't in there. Priority is separate.
  ALTER TABLE library_entries ADD COLUMN queue_position INTEGER;
  ALTER TABLE library_entries ADD COLUMN priority TEXT;
  ALTER TABLE library_entries ADD COLUMN wants_replay INTEGER NOT NULL DEFAULT 0 CHECK (wants_replay IN (0, 1));
  ALTER TABLE library_entries ADD COLUMN hides_progress INTEGER NOT NULL DEFAULT 0 CHECK (hides_progress IN (0, 1));
  -- A day such as 2026-12-24, as the player's calendar had it.
  ALTER TABLE library_entries ADD COLUMN finished_on TEXT;
  -- Which parts of its page show, and in what order. Null follows the setting for every game.
  ALTER TABLE library_entries ADD COLUMN sections TEXT;
  ALTER TABLE editions ADD COLUMN format TEXT;
  ALTER TABLE editions ADD COLUMN store TEXT;
  `,

  `
  -- What the player hid, such as a spoiler. src/domain/journal/hidden.ts names the parts.
  CREATE TABLE hidden_parts (
    record TEXT NOT NULL,
    record_id TEXT NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    parts TEXT NOT NULL,
    label TEXT,
    -- The playthrough it was unlocked for. In another one it is hidden again.
    shown_in TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (record, record_id)
  ) STRICT;
  CREATE INDEX hidden_parts_by_game ON hidden_parts (game_id);

  -- A smaller copy for lists, made on the phone when one first needs it. Not in backups.
  ALTER TABLE pictures ADD COLUMN small TEXT;

  -- Places an entry is about besides entries.place_id, and discoveries besides entries.source_id.
  CREATE TABLE entry_places (
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    place_id TEXT NOT NULL REFERENCES places (id) ON DELETE RESTRICT,
    PRIMARY KEY (entry_id, place_id)
  ) STRICT;
  CREATE INDEX entry_places_by_place ON entry_places (place_id);
  CREATE TABLE entry_discoveries (
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    discovery_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    PRIMARY KEY (entry_id, discovery_id)
  ) STRICT;
  CREATE INDEX entry_discoveries_by_discovery ON entry_discoveries (discovery_id);

  -- From Start session until End session, however often the timer stops in between.
  CREATE TABLE sittings (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    -- What was saved when it ended. Null while it is open, or when there was nothing to save.
    session_id TEXT REFERENCES sessions (id) ON DELETE RESTRICT,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE UNIQUE INDEX one_open_sitting ON sittings (game_id) WHERE ended_at IS NULL;
  CREATE INDEX sittings_by_session ON sittings (session_id);
  ALTER TABLE plays ADD COLUMN sitting_id TEXT REFERENCES sittings (id) ON DELETE RESTRICT;

  -- The to-dos picked as goals for it.
  CREATE TABLE sitting_goals (
    sitting_id TEXT NOT NULL REFERENCES sittings (id) ON DELETE RESTRICT,
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    PRIMARY KEY (sitting_id, entry_id)
  ) STRICT;
  CREATE INDEX sitting_goals_by_entry ON sitting_goals (entry_id);
  ${sittingsFromPlays}

  -- "Where I left off" is now the recap, above the journal. Pages the player put in their own order stay.
  UPDATE settings SET value = CASE
      WHEN value LIKE '%-stops%' THEN '-stops,' || replace(value, ',-stops', '')
      ELSE 'stops,' || replace(value, ',stops', '')
    END
    WHERE key = 'gameSections'
      AND replace(value, '-', '') = 'journal,places,people,photos,links,stops,rating,status';
  UPDATE library_entries SET sections = CASE
      WHEN sections LIKE '%-stops%' THEN '-stops,' || replace(sections, ',-stops', '')
      ELSE 'stops,' || replace(sections, ',stops', '')
    END
    WHERE replace(sections, '-', '') = 'journal,places,people,photos,links,stops,rating,status';
  `,

  `
  -- Tabs the player turned on or off for one game. Places and characters hidden on a page stay hidden.
  ALTER TABLE library_entries ADD COLUMN tabs TEXT;
  UPDATE library_entries SET tabs = CASE
      WHEN sections NOT LIKE '%-people%' THEN '-place'
      WHEN sections NOT LIKE '%-places%' THEN '-person'
      ELSE '-place,-person'
    END
    WHERE sections LIKE '%-places%' OR sections LIKE '%-people%';
  `,

  `
  -- Tabs the player made, each for one game.
  CREATE TABLE own_tabs (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    emoji TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1
  ) STRICT;
  CREATE INDEX own_tabs_by_game ON own_tabs (game_id);
  ALTER TABLE entries ADD COLUMN tab_id TEXT REFERENCES own_tabs (id) ON DELETE RESTRICT;
  CREATE INDEX entries_by_tab ON entries (tab_id);
  `,

  `
  -- What a discovery needs, what is known about it, and how it turned out.
  ALTER TABLE entries ADD COLUMN stage TEXT;
  ALTER TABLE entries ADD COLUMN needs TEXT;
  -- A list of facts, clues and theories, in the order they were written.
  ALTER TABLE entries ADD COLUMN clues TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE entries ADD COLUMN solution TEXT;
  `,

  `
  -- The two colors that stand for a photo, worked out from it when a page asks.
  ALTER TABLE pictures ADD COLUMN colors TEXT;
  -- Whether one game's page follows the theme or its cover. NULL follows the setting.
  ALTER TABLE library_entries ADD COLUMN page_colors TEXT;
  `,

  `
  -- One page of free writing for each game, apart from everything in the journal.
  ALTER TABLE library_entries ADD COLUMN notes TEXT;
  -- Both are looked up by game for every game in the library.
  CREATE INDEX sessions_by_game ON sessions (game_id);
  CREATE INDEX entries_by_game ON entries (game_id, created_at DESC);
  `,

  `
  -- A picture of a map, such as a screenshot. Each floor is a map of its own.
  CREATE TABLE maps (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    -- Not a foreign key, for the same reason as in photos.
    picture_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX maps_by_playthrough ON maps (playthrough_id);
  -- x and y run from 0 to 1 across the whole picture, so they fit every size of it.
  CREATE TABLE pins (
    id TEXT PRIMARY KEY NOT NULL,
    map_id TEXT NOT NULL REFERENCES maps (id) ON DELETE RESTRICT,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    x REAL NOT NULL CHECK (x BETWEEN 0 AND 1),
    y REAL NOT NULL CHECK (y BETWEEN 0 AND 1),
    place_id TEXT REFERENCES places (id) ON DELETE RESTRICT,
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    person_id TEXT REFERENCES people (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    CHECK ((place_id IS NOT NULL) + (entry_id IS NOT NULL) + (person_id IS NOT NULL) = 1)
  ) STRICT;
  CREATE INDEX pins_by_map ON pins (map_id);
  CREATE INDEX pins_by_place ON pins (place_id);
  CREATE INDEX pins_by_entry ON pins (entry_id);
  CREATE INDEX pins_by_person ON pins (person_id);
  `,

  `
  -- Achievements the player made up. They never stand for one from a game or a store.
  CREATE TABLE achievements (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    icon TEXT NOT NULL,
    notes TEXT,
    -- A day such as 2026-12-24, the way the player would say it. NULL until it is earned.
    earned_on TEXT,
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX achievements_by_playthrough ON achievements (playthrough_id);
  CREATE INDEX achievements_by_entry ON achievements (entry_id);
  `,

  `
  -- What kind of playthrough it is and what the player calls it. Null is the first one.
  ALTER TABLE playthroughs ADD COLUMN kind TEXT;
  ALTER TABLE playthroughs ADD COLUMN name TEXT;
  -- Where it stands, kept here while another one is current. library_entries has it for the current one.
  ALTER TABLE playthroughs ADD COLUMN play_state TEXT;
  ALTER TABLE playthroughs ADD COLUMN story INTEGER CHECK (story BETWEEN 0 AND 1000);
  ALTER TABLE playthroughs ADD COLUMN overall INTEGER CHECK (overall BETWEEN 0 AND 1000);
  ALTER TABLE playthroughs ADD COLUMN stars INTEGER CHECK (stars BETWEEN 1 AND 10);
  ALTER TABLE playthroughs ADD COLUMN review TEXT;
  ALTER TABLE playthroughs ADD COLUMN finished_on TEXT;
  ALTER TABLE playthroughs ADD COLUMN wants_replay INTEGER NOT NULL DEFAULT 0 CHECK (wants_replay IN (0, 1));
  ALTER TABLE playthroughs ADD COLUMN extra_minutes INTEGER NOT NULL DEFAULT 0;

  ALTER TABLE photos ADD COLUMN playthrough_id TEXT REFERENCES playthroughs (id) ON DELETE RESTRICT;
  ALTER TABLE links ADD COLUMN playthrough_id TEXT REFERENCES playthroughs (id) ON DELETE RESTRICT;
  ${photosAndLinksToRuns}
  `,

  `
  -- What the player thought of a game at different times, next to library_entries.review.
  CREATE TABLE reviews (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    -- A day such as 2026-12-24, as the player's calendar had it.
    day TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX reviews_by_playthrough ON reviews (playthrough_id);
  -- Stars for parts such as Music, as a list. Null means none.
  ALTER TABLE library_entries ADD COLUMN part_stars TEXT;
  ALTER TABLE playthroughs ADD COLUMN part_stars TEXT;
  `,

  `
  -- What two characters or groups are to each other. Where their cards are is kept apart from it.
  CREATE TABLE connections (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    from_id TEXT NOT NULL REFERENCES people (id) ON DELETE RESTRICT,
    to_id TEXT NOT NULL REFERENCES people (id) ON DELETE RESTRICT,
    kind TEXT NOT NULL,
    label TEXT,
    points INTEGER NOT NULL DEFAULT 0 CHECK (points IN (0, 1)),
    certainty TEXT NOT NULL,
    is_over INTEGER NOT NULL DEFAULT 0 CHECK (is_over IN (0, 1)),
    color TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    CHECK (from_id <> to_id),
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX connections_by_playthrough ON connections (playthrough_id);
  CREATE INDEX connections_by_from ON connections (from_id);
  CREATE INDEX connections_by_to ON connections (to_id);
  CREATE TABLE connection_entries (
    connection_id TEXT NOT NULL REFERENCES connections (id) ON DELETE RESTRICT,
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    PRIMARY KEY (connection_id, entry_id)
  ) STRICT;
  CREATE INDEX connection_entries_by_entry ON connection_entries (entry_id);
  -- What was in the middle of the screen. No zoom means it was never moved.
  CREATE TABLE boards (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    x REAL NOT NULL DEFAULT 0,
    y REAL NOT NULL DEFAULT 0,
    zoom REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX boards_by_playthrough ON boards (playthrough_id);
  CREATE TABLE board_cards (
    board_id TEXT NOT NULL REFERENCES boards (id) ON DELETE RESTRICT,
    person_id TEXT NOT NULL REFERENCES people (id) ON DELETE RESTRICT,
    x REAL NOT NULL,
    y REAL NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    PRIMARY KEY (board_id, person_id)
  ) STRICT;
  CREATE INDEX board_cards_by_person ON board_cards (person_id);
  `,

  `
  -- The order the player dragged a game's tabs into. Empty is the usual one.
  ALTER TABLE library_entries ADD COLUMN tab_order TEXT;

  -- When a game last went to another state, so the one that was started last comes first on Home.
  -- Several places change the state, so the journal keeps this by itself.
  ALTER TABLE library_entries ADD COLUMN state_changed_at TEXT;
  UPDATE library_entries SET state_changed_at = updated_at WHERE play_state = 'playing';
  CREATE TRIGGER library_state_changed AFTER UPDATE OF play_state ON library_entries
    WHEN new.play_state IS NOT old.play_state
    BEGIN
      UPDATE library_entries SET state_changed_at = new.updated_at WHERE game_id = new.game_id;
    END;
  `,

  `
  -- What the buttons of a game do, one on each line. Every playthrough shares them.
  ALTER TABLE library_entries ADD COLUMN controls TEXT;
  `,

  `
  -- What the player drew on a map, as JSON. A map without a picture has 'sheet' as its picture_id.
  ALTER TABLE maps ADD COLUMN drawing TEXT;
  -- The explored squares, such as '24x32:0110...'. NULL while the fog is off.
  ALTER TABLE maps ADD COLUMN fog TEXT;
  `,

  `
  -- Where the player is, such as '0.25,0.5'. Only one map of a playthrough has it.
  ALTER TABLE maps ADD COLUMN here TEXT;
  -- The layers that don't show for now, such as 'lines,pins'.
  ALTER TABLE maps ADD COLUMN off_layers TEXT;
  -- Where north is, in degrees from the top. NULL is the top.
  ALTER TABLE maps ADD COLUMN north INTEGER;
  -- For a map that grew: its squares, and where the first sheet or picture lies in them,
  -- such as '40x32@8,0,24x32'.
  ALTER TABLE maps ADD COLUMN canvas TEXT;
  `,
  `
  -- The floor of a map with more than one. Nothing for floor 1.
  ALTER TABLE pins ADD COLUMN floor INTEGER;
  -- How the player turned a map on the screen, in degrees to the right. NULL is not at all.
  ALTER TABLE maps ADD COLUMN turned INTEGER;
  `,

  `
  -- Every time a game went to another play state, so that the months it was played in can be told later.
  -- library_entries only has the newest. The app writes these itself, because switching to another
  -- playthrough also changes the state there and is no change of the game.
  CREATE TABLE state_changes (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    -- NULL until the first one begins.
    playthrough_id TEXT,
    was TEXT,
    state TEXT NOT NULL,
    source TEXT NOT NULL,
    -- The day such as 2026-12-24 it put in Finished on by itself.
    filled_day TEXT,
    changed_at TEXT NOT NULL,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX state_changes_by_game ON state_changes (game_id, changed_at);
  -- What the player said about the months a game was played in, where that differs from what the rest of
  -- the journal tells. A month such as 2026-03, or only a year when they don't know the month.
  CREATE TABLE played_months (
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    month TEXT NOT NULL,
    is_in INTEGER NOT NULL CHECK (is_in IN (0, 1)),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (game_id, month)
  ) STRICT;
  ${changesFromStates}
  `,

  `
  -- A rating as a percentage in tenths, so 8.7 out of 10 is 870, and what it was given in. This takes
  -- the place of half stars. A backup from before is changed in the same way, in backup.ts.
  ALTER TABLE library_entries ADD COLUMN score INTEGER CHECK (score BETWEEN 1 AND 1000);
  ALTER TABLE library_entries ADD COLUMN score_as TEXT CHECK (score_as IN ('stars', 'ten', 'hundred'));
  UPDATE library_entries SET score = stars * 100, score_as = 'stars' WHERE stars IS NOT NULL;
  ALTER TABLE library_entries DROP COLUMN stars;
  ALTER TABLE playthroughs ADD COLUMN score INTEGER CHECK (score BETWEEN 1 AND 1000);
  ALTER TABLE playthroughs ADD COLUMN score_as TEXT CHECK (score_as IN ('stars', 'ten', 'hundred'));
  UPDATE playthroughs SET score = stars * 100, score_as = 'stars' WHERE stars IS NOT NULL;
  ALTER TABLE playthroughs DROP COLUMN stars;
  `,

  `
  -- A script for a video about a game. It belongs to the game and not to one playthrough.
  CREATE TABLE scripts (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    -- What it started as, such as 'review'.
    kind TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    UNIQUE (id, game_id)
  ) STRICT;
  CREATE UNIQUE INDEX one_script_per_game ON scripts (game_id) WHERE deleted_at IS NULL;
  CREATE TABLE script_parts (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    script_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    -- NULL until something is written.
    text TEXT,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    UNIQUE (id, game_id),
    FOREIGN KEY (script_id, game_id) REFERENCES scripts (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX script_parts_by_script ON script_parts (script_id, position);
  -- Something in the journal to use in the script. Only a link, such as 'entry' and its id.
  CREATE TABLE script_notes (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    -- NULL while it waits for a part. One whose part was deleted waits too.
    part_id TEXT,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (part_id, game_id) REFERENCES script_parts (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX script_notes_by_game ON script_notes (game_id);
  CREATE INDEX script_notes_by_source ON script_notes (source_id);
  `,

  `
  -- Where the player is going next, a row each time they say so. The newest one holds. It is typed or a
  -- to-do, and with neither they are going nowhere yet. One with a session was picked as that ended.
  CREATE TABLE goings (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    text TEXT CHECK (length(trim(text)) > 0),
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    session_id TEXT REFERENCES sessions (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    CHECK (text IS NULL OR entry_id IS NULL),
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX goings_by_playthrough ON goings (playthrough_id, created_at);
  CREATE INDEX goings_by_entry ON goings (entry_id);
  CREATE INDEX goings_by_session ON goings (session_id);
  -- What the player says an item is not for: a note, or a door by where it stands on its map.
  CREATE TABLE not_here (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    item_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    entry_id TEXT REFERENCES entries (id) ON DELETE RESTRICT,
    map_id TEXT REFERENCES maps (id) ON DELETE RESTRICT,
    door TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    CHECK ((entry_id IS NULL) <> (map_id IS NULL)),
    CHECK ((map_id IS NULL) = (door IS NULL)),
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX not_here_by_playthrough ON not_here (playthrough_id);
  CREATE INDEX not_here_by_item ON not_here (item_id);
  `,

  `
  -- Each playthrough that was finished once, for the player's level. It stays when the game changes or is
  -- deleted, so a level never drops. That's why these only name a game and are no foreign keys.
  CREATE TABLE finishes (
    id TEXT PRIMARY KEY NOT NULL,
    -- NULL once the game was deleted for good.
    of_game TEXT,
    -- NULL until the game has a playthrough.
    of_run TEXT,
    -- The change of play state that did it. Undo takes both out.
    change_id TEXT,
    -- 'before' was finished before it was added, or came in as a list.
    kind TEXT NOT NULL CHECK (kind IN ('played', 'before')),
    finished_at TEXT NOT NULL
  ) STRICT;
  CREATE UNIQUE INDEX one_finish_per_run ON finishes (of_game, coalesce(of_run, '')) WHERE of_game IS NOT NULL;
  -- The app's own badges. The player's achievements for a game are in achievements.
  CREATE TABLE badges (
    id TEXT PRIMARY KEY NOT NULL,
    earned_at TEXT NOT NULL
  ) STRICT;
  ${finishesFromStates}
  `,

  `
  -- What sort of thing a row is, from src/domain/games/kinds.ts. This app only makes games.
  ALTER TABLE games ADD COLUMN kind TEXT NOT NULL DEFAULT 'game';
  ALTER TABLE collections ADD COLUMN emoji TEXT;
  -- NULL until the player puts them in order. Those come last, by name.
  ALTER TABLE collections ADD COLUMN position INTEGER;
  -- How a game stands on a shelf. Only looks: what is on a shelf is said elsewhere, so a row can be left
  -- over, and without one it is a cover in the usual order.
  CREATE TABLE placements (
    -- A filter of the library, such as 'playing', or 'in:' and the ID of a collection.
    shelf TEXT NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    -- NULL is the cover.
    pose TEXT,
    -- Only on the player's own shelves. NULL until they put it in order.
    position INTEGER,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (shelf, game_id),
    CHECK (pose IS NOT NULL OR position IS NOT NULL)
  ) STRICT;
  CREATE INDEX placements_by_game ON placements (game_id);
  `,

  `
  -- A picture for the back of its box in the bookcase, written like games.cover. Empty means its name.
  ALTER TABLE games ADD COLUMN spine TEXT;
  `,

  `
  -- A game can have several scripts. The one with the highest number was opened last, and is the one that shows.
  DROP INDEX one_script_per_game;
  ALTER TABLE scripts ADD COLUMN name TEXT NOT NULL DEFAULT 'Script' CHECK (length(trim(name)) > 0);
  ALTER TABLE scripts ADD COLUMN opened INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX scripts_by_game ON scripts (game_id);
  UPDATE scripts SET name = CASE kind
    WHEN 'review' THEN 'Review'
    WHEN 'essay' THEN 'Video essay'
    WHEN 'points' THEN 'Talking points'
    WHEN 'quick' THEN 'Quick review'
    WHEN 'retro' THEN 'Old game today'
    WHEN 'story' THEN 'Story and theories'
    WHEN 'journey' THEN 'My playthrough'
    WHEN 'versus' THEN 'Two games compared'
    WHEN 'top' THEN 'Top five'
    ELSE 'Script'
  END;
  `,

  `
  -- The tabs a game's layout starts with. Empty leaves it to the genre, as before.
  ALTER TABLE library_entries ADD COLUMN starting_tabs TEXT;
    `,

  `
  -- 1 for a game that lies beside the stack before it instead of on it, and starts one of its own.
  ALTER TABLE placements ADD COLUMN apart INTEGER;
  `,

  `
  -- The files of a folder that is written in on both sides, as they were when both sides last said the same.
  -- It is saved with the notes, so an older journal knows that a newer file isn't its own.
  CREATE TABLE kept_files (
    -- Such as 'entry/' and its ID.
    page TEXT PRIMARY KEY NOT NULL,
    path TEXT NOT NULL,
    -- Marks from src/domain/files/vault-page.ts, never the words. NULL for a page without words that come back.
    text_mark TEXT,
    words_mark TEXT NOT NULL,
    block_mark TEXT NOT NULL,
    name_mark TEXT NOT NULL,
    -- Everything the app put in it. NULL means that it has to be compared again.
    made_mark TEXT,
    -- To see without reading it that a file is the same. NULL means that it has to be read.
    size INTEGER,
    modified REAL
  ) STRICT;
  `,

  `
  -- Since when the player calls a to-do a goal. It stays one from session to session until it is done.
  -- What was a goal in each session stays in sitting_goals, which is written when that session ends.
  ALTER TABLE entries ADD COLUMN goal_at TEXT;
  ${goalsFromSittings}
  `,

  `
  -- The colors of a picture beside its ID, apart from the picture itself. In the table they come after
  -- the photo, so SQLite had to read through every cover to list the games.
  CREATE INDEX picture_colors ON pictures (id, colors);
  `,

  `
  -- Words that were written on two devices at once and lost, until the player says what to do with them.
  CREATE TABLE kept_versions (
    id TEXT PRIMARY KEY NOT NULL,
    -- The table, the row and the column they were for. The record can be gone, so these are no foreign keys.
    record TEXT NOT NULL,
    record_id TEXT NOT NULL,
    part TEXT NOT NULL,
    value TEXT NOT NULL,
    of_game TEXT,
    -- Part of the record was hidden at the time, which nobody could tell any more once it is gone.
    was_hidden INTEGER NOT NULL DEFAULT 0 CHECK (was_hidden IN (0, 1)),
    updated_at TEXT NOT NULL
  ) STRICT;

  -- How each record was when this device and the server last agreed. Only about this device, so it is in no backup.
  CREATE TABLE sync_rows (
    record TEXT NOT NULL,
    key TEXT NOT NULL,
    -- As JSON, without what is empty or the usual. NULL once it was deleted for good.
    body TEXT,
    -- The server's number for this version. 0 was never there.
    seq INTEGER NOT NULL,
    -- 1 for a picture that is on the server and not here yet.
    waits INTEGER NOT NULL DEFAULT 0 CHECK (waits IN (0, 1)),
    PRIMARY KEY (record, key)
  ) STRICT;
  -- The code, how far this device has read, and whether it waits for the player.
  CREATE TABLE sync_state (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  ) STRICT;
  `,

  `
  -- What a game is about and who made it, from the lookup or written by the player.
  ALTER TABLE games ADD COLUMN description TEXT;
  ALTER TABLE games ADD COLUMN developer TEXT;
  ALTER TABLE games ADD COLUMN publisher TEXT;
  ALTER TABLE games ADD COLUMN players TEXT;
  `,

  `
  -- What the player puts on a timeline themselves.
  CREATE TABLE events (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL,
    playthrough_id TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    icon TEXT NOT NULL,
    notes TEXT,
    -- A real day such as 2026-12-24, 2026-12 or 2026. NULL for something in the story of the game.
    day TEXT,
    -- When it was in the story, in the game's own words. NULL when the player didn't say.
    story_date TEXT,
    -- Its place in the story, which only the player knows.
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT,
    FOREIGN KEY (playthrough_id, game_id) REFERENCES playthroughs (id, game_id) ON DELETE RESTRICT
  ) STRICT;
  CREATE INDEX events_by_playthrough ON events (playthrough_id);
  `,

  `
  -- A manual is a guide that lies in the case of its game. A PDF has pdf: and the SHA-256 of its file as url.
  ALTER TABLE links ADD COLUMN is_manual INTEGER NOT NULL DEFAULT 0 CHECK (is_manual IN (0, 1));
  -- Where the player stopped reading, as in src/domain/journal/reading-place.ts.
  ALTER TABLE links ADD COLUMN place TEXT;
  `,

  `
  -- Other names for an item or a place, as a list in JSON like those of people.
  ALTER TABLE entries ADD COLUMN aliases TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE places ADD COLUMN aliases TEXT NOT NULL DEFAULT '[]';
  -- The slot or file the player saved in, in their own words.
  ALTER TABLE sessions ADD COLUMN save_slot TEXT;
  -- A picture of what the buttons do. It belongs to the game, like the text of the controls, so it has no playthrough.
  ALTER TABLE photos ADD COLUMN is_controls INTEGER NOT NULL DEFAULT 0 CHECK (is_controls IN (0, 1));
  `,

  `
  -- Drawings that belong to a note, as lines and not as pictures. A note can have several.
  CREATE TABLE sketches (
    id TEXT PRIMARY KEY NOT NULL,
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE RESTRICT,
    entry_id TEXT NOT NULL REFERENCES entries (id) ON DELETE RESTRICT,
    drawing TEXT NOT NULL,
    -- The same with fewer points, so a list never reads the large ones.
    preview TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deleted_at TEXT
  ) STRICT;
  CREATE INDEX sketches_by_game ON sketches (game_id, created_at);
  CREATE INDEX sketches_by_entry ON sketches (entry_id);
  `,

  `
  -- Which tabs Focus Mode has for this game, such as "goals,guide,item". Empty is the usual ones.
  ALTER TABLE library_entries ADD COLUMN focus_tabs TEXT;
  `,
];

export const latestSchemaVersion = migrations.length;

async function schemaVersion(sql: Sql): Promise<number> {
  const row = await sql.first<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/** Has something in it, in an older format. */
export async function isBehind(db: Database): Promise<boolean> {
  const found = await db.read(schemaVersion);
  return found > 0 && found < latestSchemaVersion;
}

/**
 * Brings the journal up to date. Each step and its version number are saved
 * together, so an interrupted upgrade resumes from the last finished step.
 */
export async function migrate(db: Database, steps: readonly string[] = migrations): Promise<void> {
  const found = await db.read(schemaVersion);
  if (found > steps.length) {
    throw new NewerJournalError(
      `Journal format ${found} is newer than this app understands (${steps.length}).`,
    );
  }

  for (let version = found + 1; version <= steps.length; version++) {
    await db.transaction(async (sql) => {
      if ((await schemaVersion(sql)) >= version) return;
      await sql.exec(steps[version - 1]);
      const broken = await sql.all('PRAGMA foreign_key_check');
      if (broken.length > 0) {
        throw new Error(`Upgrade to journal format ${version} left ${broken.length} broken links.`);
      }
      await sql.exec(`PRAGMA user_version = ${version}`);
    });
  }
}
