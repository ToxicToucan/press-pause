/** Saves a switch in Options. */

import { useJournal } from '@/state/journal-context';

import { useUndo } from './undo';

type Setting =
  | 'backupPdfs'
  | 'coverGlow'
  | 'shelfGlow'
  | 'consoleJokes'
  | 'shelfSections'
  | 'shelfNames'
  | 'shelfMatches'
  | 'coverPercent'
  | 'easyText'
  | 'buzz'
  | 'sounds'
  | 'trashBin'
  | 'screenStaysOn'
  | 'islandTimer'
  | 'namedWhenLocked'
  | 'photoAlbum'
  | 'player'
  | 'scripts';

/** Saves a setting that is on or off, and offers to try again when that fails. */
export function useSwitchSetting() {
  const { settings } = useJournal();
  const offer = useUndo();
  return (setting: Setting, on: boolean) => {
    const save = () => settings.set(setting, on ? 'on' : 'off');
    save().catch(() => offer("That didn't save", save, 'Try again'));
  };
}
