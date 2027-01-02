/**
 * The player's settings, one row for each. Each part turns what was saved into a value the app can
 * use, and falls back to the default when it can't.
 */

import type { Database, Sql } from './database';

/**
 * Every setting, and whether the player's other devices get it too. What depends on a screen, a voice
 * or a file of one device stays there.
 */
const settings = {
  theme: 'everywhere',
  libraryView: 'here',
  librarySort: 'everywhere',
  libraryOrder: 'everywhere',
  gamePicture: 'everywhere',
  gameOpens: 'everywhere',
  pageColors: 'everywhere',
  gameSections: 'everywhere',
  startingLayout: 'everywhere',
  ownLayouts: 'everywhere',
  optionBoxes: 'everywhere',
  backBoxes: 'everywhere',
  noteBoxes: 'everywhere',
  coverGlow: 'everywhere',
  shelfGlow: 'everywhere',
  consoleJokes: 'everywhere',
  shelfLook: 'everywhere',
  shelfSections: 'everywhere',
  shelfNames: 'everywhere',
  shelfMatches: 'everywhere',
  turnHint: 'everywhere',
  /** How often it was shown. A new phone may show it a few times more. */
  turnHintsSeen: 'here',
  coverPercent: 'everywhere',
  ratingScale: 'everywhere',
  recapOpen: 'here',
  sessionQuestions: 'everywhere',
  gameList: 'here',
  lastGame: 'here',
  nowPicked: 'everywhere',
  notepadPage: 'here',
  closedBoxes: 'here',
  listenMode: 'here',
  voice: 'here',
  voiceSpeed: 'here',
  listenSkip: 'here',
  favoriteVoices: 'here',
  voiceOffer: 'here',
  sayAs: 'everywhere',
  buzz: 'here',
  sounds: 'here',
  caseSound: 'everywhere',
  trashBin: 'everywhere',
  photoAlbum: 'here',
  /** The pen of the drawing page: this phone may have an Apple Pencil and another one not. */
  pen: 'here',
  easyText: 'here',
  timer: 'everywhere',
  screenStaysOn: 'here',
  /** After how many seconds the buttons of Focus Mode leave. */
  focusRest: 'here',
  islandTimer: 'here',
  namedWhenLocked: 'here',
  yearLeavesOut: 'everywhere',
  yearHidesTime: 'everywhere',
  yearView: 'everywhere',
  yearPutAway: 'everywhere',
  friendLeavesOut: 'everywhere',
  scripts: 'everywhere',
  keepsInVault: 'here',
  scriptSpeed: 'everywhere',
  scriptLength: 'everywhere',
  scriptLeavesOut: 'everywhere',
  timelineOrder: 'everywhere',
  timelineView: 'everywhere',
  player: 'everywhere',
  playerLook: 'everywhere',
  /** When the last backup file was made. The file has it too, so it still matches the journal. */
  lastBackup: 'here',
  /** Whether a backup takes the PDFs of manuals and guides along. */
  backupPdfs: 'here',
  sampleGame: 'everywhere',
  sampleVersion: 'everywhere',
  /** What the player calls themselves. */
  profileName: 'everywhere',
} as const;

type SettingKey = keyof typeof settings;

export const syncedSettings = (Object.keys(settings) as SettingKey[]).filter(
  (key) => settings[key] === 'everywhere',
);

/** Reads and saves settings, by name. */
export function createSettingsRepository(db: Database, { now }: { now: () => Date }) {
  const save = (key: SettingKey, value: string) => (sql: Sql) =>
    sql.run(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      key,
      value,
      now().toISOString(),
    );
  return {
    get: (key: SettingKey): Promise<string | null> =>
      db.read(async (sql) => {
        const row = await sql.first<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
        return row?.value ?? null;
      }),

    set: (key: SettingKey, value: string): Promise<void> => db.transaction(save(key, value)),

    /** Tells no screen, for what is already shown everywhere it matters. */
    setQuietly: (key: SettingKey, value: string): Promise<void> => db.quietTransaction(save(key, value)),
  };
}

export type SettingsRepository = ReturnType<typeof createSettingsRepository>;
