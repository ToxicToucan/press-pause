/**
 * The player's settings, one row for each. Each part turns what was saved into a value the app can
 * use, and falls back to the default when it can't.
 */

import type { Database, Sql } from './database';

type SettingKey =
  | 'theme'
  | 'libraryView'
  | 'librarySort'
  | 'libraryOrder'
  | 'gamePicture'
  | 'gameOpens'
  | 'pageColors'
  | 'gameSections'
  | 'startingLayout'
  | 'ownLayouts'
  | 'optionBoxes'
  | 'backBoxes'
  | 'noteBoxes'
  | 'coverGlow'
  | 'shelfGlow'
  | 'consoleJokes'
  | 'shelfLook'
  | 'shelfSections'
  | 'shelfNames'
  | 'coverPercent'
  | 'ratingScale'
  | 'recapOpen'
  | 'sessionQuestions'
  | 'gameList'
  | 'lastGame'
  | 'nowPicked'
  | 'notepadPage'
  | 'closedBoxes'
  | 'listenMode'
  | 'voice'
  | 'voiceSpeed'
  | 'voiceOffer'
  | 'sayAs'
  | 'buzz'
  | 'sounds'
  | 'caseSound'
  | 'trashBin'
  | 'photoAlbum'
  | 'easyText'
  | 'timer'
  | 'islandTimer'
  | 'namedWhenLocked'
  | 'yearLeavesOut'
  | 'yearHidesTime'
  | 'yearView'
  | 'yearPutAway'
  | 'friendLeavesOut'
  | 'scripts'
  | 'keepsInVault'
  | 'scriptSpeed'
  | 'scriptLength'
  | 'scriptLeavesOut'
  | 'timelineOrder'
  | 'player'
  | 'playerLook'
  /** When the last backup file was made. The file has it too, so it still matches the journal. */
  | 'lastBackup'
  | 'sampleGame'
  | 'sampleVersion';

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
