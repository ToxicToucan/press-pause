/**
 * Puts the storage together. `openJournal` opens the database, brings it up to date and gives one
 * object with a part for each subject, such as `journal.games` or `journal.entries`. Screens use
 * nothing else.
 */

import { createAchievementRepository, type AchievementRepository } from './achievements';
import { createEventRepository, type EventRepository } from './events';
import { createBackupRepository, type BackupRepository } from './backup';
import type { PdfFiles } from './backup-pdfs';
import { createCollectionRepository, type CollectionRepository } from './collections';
import { Database, type SqlDriver } from './database';
import { createDraftRepository, type DraftRepository } from './drafts';
import { createEntryRepository, type EntryRepository } from './entries';
import { cleanUpPhotos, createGameRepository, type GameRepository } from './games';
import type { RecordTools } from './record-tools';
import { createGoingRepository, type GoingRepository } from './goings';
import { createGuideNoteRepository, type GuideNoteRepository } from './guide-notes';
import { createHiddenRepository, type HiddenRepository } from './hidden';
import { createInboxRepository, type InboxRepository } from './inbox';
import { createKeptFileRepository, type KeptFileRepository } from './vault-files';
import { createLinkRepository, type LinkRepository } from './links';
import { createConnectionRepository, type ConnectionRepository } from './connections';
import { createManyRepository, type ManyRepository } from './many-games';
import { createMapRepository, type MapRepository } from './maps';
import { isBehind, migrate } from './migrations';
import { createOwnTabRepository, type OwnTabRepository } from './own-tabs';
import { createPageRepository, type PageRepository } from './notepad-pages';
import { createPersonRepository, type PersonRepository } from './people';
import { createPhotoRepository, type PhotoRepository } from './photos';
import { createPlaceRepository, type PlaceRepository } from './places';
import { createPlayerRepository, type PlayerRepository } from './player';
import { createPlayTimeRepository, type PlayTimeRepository } from './play-time';
import { createPlaythroughRepository, type PlaythroughRepository } from './playthroughs';
import { createReviewRepository, type ReviewRepository } from './reviews';
import { createScreenNameRepository, type ScreenNameRepository } from './screen-names';
import { createScriptRepository, type ScriptRepository } from './scripts';
import { createSearchRepository, type SearchRepository } from './search';
import { createSessionRepository, type SessionRepository } from './sessions';
import { createSettingsRepository, type SettingsRepository } from './settings';
import { createSpreadsheetRepository, type SpreadsheetRepository } from './spreadsheet';
import { createSketchRepository, type SketchRepository } from './sketches';
import { createShelfRepository, type ShelfRepository } from './shelves';
import { createSyncRepository, type SyncRepository } from './sync';
import { createTimelineRepository, type TimelineRepository } from './timeline';
import { createYearRepository, type YearRepository } from './years';
import { createTrashRepository, type TrashRepository } from './trash';

export type Journal = {
  games: GameRepository;
  many: ManyRepository;
  playthroughs: PlaythroughRepository;
  entries: EntryRepository;
  places: PlaceRepository;
  people: PersonRepository;
  ownTabs: OwnTabRepository;
  sessions: SessionRepository;
  goings: GoingRepository;
  playTime: PlayTimeRepository;
  links: LinkRepository;
  collections: CollectionRepository;
  shelves: ShelfRepository;
  inbox: InboxRepository;
  photos: PhotoRepository;
  sketches: SketchRepository;
  maps: MapRepository;
  connections: ConnectionRepository;
  achievements: AchievementRepository;
  events: EventRepository;
  reviews: ReviewRepository;
  guideNotes: GuideNoteRepository;
  screenNames: ScreenNameRepository;
  scripts: ScriptRepository;
  hidden: HiddenRepository;
  years: YearRepository;
  timeline: TimelineRepository;
  player: PlayerRepository;
  trash: TrashRepository;
  spreadsheet: SpreadsheetRepository;
  search: SearchRepository;
  pages: PageRepository;
  keptFiles: KeptFileRepository;
  drafts: DraftRepository;
  settings: SettingsRepository;
  backup: BackupRepository;
  sync: SyncRepository;
  onChange: Database['onChange'];
  /** Many saves in a row that the pages hear of once. */
  together: Database['together'];
  /** Goes up with everything that is saved, also what no screen hears of. */
  edition: () => number;
  close: () => Promise<void>;
};

/**
 * `beforeUpdate` runs when the journal is about to get a new format. If it fails, the journal still opens.
 * `pdfs` are the files of manuals and guides, which a backup can take along.
 */
export async function openJournal(
  driver: SqlDriver,
  tools: RecordTools,
  beforeUpdate?: () => Promise<unknown>,
  pdfs: PdfFiles | null = null,
): Promise<Journal> {
  const db = new Database(driver);
  try {
    // FULL makes SQLite flush each save to disk before we report it as saved.
    await db.configure(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      -- What is deleted for good gets written over, not only unlinked.
      PRAGMA secure_delete = ON;
    `);
    if (beforeUpdate && (await isBehind(db))) await beforeUpdate().catch(() => undefined);
    await migrate(db);
    await cleanUpPhotos(db);
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
  // These are made first, because others below use them to do their work.
  const entries = createEntryRepository(db, tools);
  const inbox = createInboxRepository(db, tools, entries);
  const places = createPlaceRepository(db, tools);
  const people = createPersonRepository(db, tools);
  return {
    games: createGameRepository(db, tools),
    many: createManyRepository(db, tools),
    playthroughs: createPlaythroughRepository(db, tools),
    entries,
    places,
    people,
    ownTabs: createOwnTabRepository(db, tools),
    sessions: createSessionRepository(db, tools),
    goings: createGoingRepository(db, tools),
    playTime: createPlayTimeRepository(db, tools, entries),
    links: createLinkRepository(db, tools),
    collections: createCollectionRepository(db, tools),
    shelves: createShelfRepository(db, tools),
    inbox,
    photos: createPhotoRepository(db, tools),
    sketches: createSketchRepository(db, tools, entries),
    maps: createMapRepository(db, tools),
    connections: createConnectionRepository(db, tools),
    achievements: createAchievementRepository(db, tools),
    events: createEventRepository(db, tools),
    reviews: createReviewRepository(db, tools),
    guideNotes: createGuideNoteRepository(db, tools, entries),
    screenNames: createScreenNameRepository(db, tools, { entries, places, people }),
    scripts: createScriptRepository(db, tools),
    hidden: createHiddenRepository(db, tools),
    years: createYearRepository(db, tools),
    timeline: createTimelineRepository(db),
    player: createPlayerRepository(db, tools),
    trash: createTrashRepository(db, tools),
    spreadsheet: createSpreadsheetRepository(db, tools),
    search: createSearchRepository(db),
    pages: createPageRepository(db, tools, { entries, inbox }),
    keptFiles: createKeptFileRepository(db, tools, { entries, people, places, inbox }),
    drafts: createDraftRepository(db, tools),
    settings: createSettingsRepository(db, tools),
    backup: createBackupRepository(db, tools, undefined, pdfs),
    sync: createSyncRepository(db, tools),
    onChange: (listener) => db.onChange(listener),
    together: (work) => db.together(work),
    edition: () => db.edition,
    close: () => db.close(),
  };
}
