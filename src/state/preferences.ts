/**
 * Hooks for the player's settings: `useSavedTheme`, `useBuzz` and the like. Each one stays up to
 * date by itself. Hooks for games, notes and other records are in records.ts.
 */

import { useCallback } from 'react';

import { hasConsoleJokes } from '@/config/console-names';
import { toShelfLook } from '@/domain/shelves/bookcase';
import type { PageColors } from '@/domain/games/game';
import { toLeftOut } from '@/domain/pictures/friend-picture';
import { layoutChoices, readOwnLayouts, startingLayout } from '@/domain/games/layouts';
import { toLibraryOrder, toLibrarySort, toNowPicked } from '@/domain/games/library';
import { toListenMode } from '@/domain/listen/narration';
import { toSkipSeconds } from '@/domain/listen/skip';
import { toFavoriteVoices } from '@/domain/listen/voice-packs';
import { toSayAs, toVoiceSpeed, type VoiceChoice } from '@/domain/listen/voice';
import { isScale, type Scale } from '@/domain/games/score';
import { toSections } from '@/domain/games/sections';
import { toRestTime } from '@/domain/games/focus';
import { toCaseSound } from '@/domain/app/sounds';
import { toLeftOut as toLeftOutOfScript, toScriptLength, toTalkSpeed } from '@/domain/writing/script';
import type { Journal } from '@/storage/journal';
import { toThemeChoice } from '@/theme';
import { useJournalQuery, useKept, useLooksOf } from './journal-query';

const savedBackupPdfs = async (journal: Journal) => (await journal.settings.get('backupPdfs')) !== 'off';

/** Whether a backup takes the PDFs of manuals and guides along. */
export const useBackupPdfs = () => useKept(savedBackupPdfs);

const savedYearChoices = async ({ settings }: Journal) => ({
  isList: (await settings.get('yearView')) === 'list',
  /** The year whose box was put away on Home. */
  putAway: await settings.get('yearPutAway'),
});

export const useYearChoices = () => useKept(savedYearChoices);

const savedLeftOut = async ({ settings }: Journal) => ({
  games: ((await settings.get('yearLeavesOut')) ?? '').split(',').filter(Boolean),
  time: (await settings.get('yearHidesTime')) === 'yes',
});

/** What the player keeps off the picture of a year. It stays off every year until they change it. */
export const useYearLeftOut = () => useKept(savedLeftOut);

const savedFriendParts = async ({ settings }: Journal) => toLeftOut(await settings.get('friendLeavesOut'));

/** What the player keeps off a picture for a friend, whichever game it is about. */
export const useFriendLeftOut = () => useKept(savedFriendParts);

const savedTheme = async (journal: Journal) => toThemeChoice(await journal.settings.get('theme'));

export const useSavedTheme = () => useKept(savedTheme);

const savedEasyText = async (journal: Journal) => (await journal.settings.get('easyText')) === 'on';

/** Whether notes and lists use the plainer font. */
export const useEasyText = () => useLooksOf(savedEasyText);

/** Covers, or a plain list. */
type LibraryView = 'covers' | 'list';

const savedLibraryView = async (journal: Journal): Promise<LibraryView> =>
  (await journal.settings.get('libraryView')) === 'list' ? 'list' : 'covers';

export const useLibraryView = () => useKept(savedLibraryView);

export const savedLibrarySort = async (journal: Journal) =>
  toLibrarySort(await journal.settings.get('librarySort'));

export const useLibrarySort = () => useKept(savedLibrarySort);

export const savedLibraryOrder = async (journal: Journal) =>
  toLibraryOrder(await journal.settings.get('libraryOrder'));

/** The IDs of the games in the player's own order, for the sort called Custom. */
export const useLibraryOrder = () => useKept(savedLibraryOrder);

/** How a game's picture shows on its page. */
export const gamePictures = { banner: 'Banner', backdrop: 'Backdrop', both: 'Both' } as const;
export type GamePicture = keyof typeof gamePictures;

const savedGamePicture = async (journal: Journal): Promise<GamePicture> => {
  const saved = await journal.settings.get('gamePicture');
  return saved !== null && saved in gamePictures ? (saved as GamePicture) : 'banner';
};

/** The tab a game's page starts on. */
export const gameStarts = { journal: 'Journal', notes: 'Notes' } as const;
export type GameStart = keyof typeof gameStarts;

const savedGameStart = async (journal: Journal): Promise<GameStart> =>
  (await journal.settings.get('gameOpens')) === 'notes' ? 'notes' : 'journal';

export const useGameStart = () => useKept(savedGameStart);

export const useGamePicture = () => useKept(savedGamePicture);

const savedScale = async (journal: Journal): Promise<Scale> => {
  const saved = await journal.settings.get('ratingScale');
  return isScale(saved) ? saved : 'stars';
};

/** What the player last typed a rating in. */
export const useRatingScale = () => useLooksOf(savedScale);

const savedPageColors = async (journal: Journal): Promise<PageColors> =>
  (await journal.settings.get('pageColors')) === 'cover' ? 'cover' : 'theme';

/** Where every game's page gets its colors, unless a game has its own choice. */
export const usePageColors = () => useKept(savedPageColors);

const savedSections = async (journal: Journal) => toSections(await journal.settings.get('gameSections'));

/** The parts of a game's page, for every game that has no arrangement of its own. */
export const useSections = () => useKept(savedSections);

/** All layouts to choose from, with the player's own, and the one new games get. */
const savedLayouts = async (journal: Journal) => {
  const [arrangement, own, starting] = await Promise.all([
    journal.settings.get('gameSections'),
    journal.settings.get('ownLayouts'),
    journal.settings.get('startingLayout'),
  ]);
  const shared = toSections(arrangement);
  const mine = readOwnLayouts(own);
  const choices = layoutChoices(shared, mine);
  return {
    shared,
    own: mine,
    choices,
    starting: startingLayout(choices, starting),
  };
};

/** Every layout for a game's page, the player's own too, and the one new games start with. */
export const useLayouts = () => useKept(savedLayouts);

/** The settings that keep the order of the boxes on a page of their own. */
export type BoxOrder = 'optionBoxes' | 'backBoxes' | 'noteBoxes';

/** The order as it was saved, null while the boxes were never moved. */
export const useBoxOrder = (order?: BoxOrder) =>
  useJournalQuery(
    useCallback(async (journal: Journal) => (order ? journal.settings.get(order) : null), [order]),
    `order/${order}`,
  );

const savedNowPicked = async (journal: Journal) => toNowPicked(await journal.settings.get('nowPicked'));

/** The game the player put in Now playing, and when. */
export const useNowPicked = () => useKept(savedNowPicked);

const savedListenMode = async (journal: Journal) => toListenMode(await journal.settings.get('listenMode'));

/**
 * The answer about a better voice comes with the choice, and is read first. On its own it could arrive
 * before the new voice, and Listen would start with the old one.
 */
const savedVoiceChoice = async ({ settings }: Journal): Promise<VoiceChoice & { wasOffered: boolean }> => ({
  wasOffered: (await settings.get('voiceOffer')) === 'done',
  voiceId: (await settings.get('voice')) || null,
  speed: toVoiceSpeed(await settings.get('voiceSpeed')),
  sayAs: toSayAs(await settings.get('sayAs')),
  skip: toSkipSeconds(await settings.get('listenSkip')),
});

/** The voice Listen uses, its speed, how to say some words, and whether a better voice was offered. */
export const useVoiceChoice = () => useKept(savedVoiceChoice);

const savedFavoriteVoices = async (journal: Journal) =>
  toFavoriteVoices(await journal.settings.get('favoriteVoices'));

/** The voices with a star. */
export const useFavoriteVoices = () => useKept(savedFavoriteVoices);

/** What Listen reads. */
export const useListenMode = () => useKept(savedListenMode);

const savedRecapOpen = async (journal: Journal) => (await journal.settings.get('recapOpen')) === 'yes';

/** Whether the recap on a game's page was left open. */
export const useRecapOpen = () => useKept(savedRecapOpen);

const savedSessionQuestions = (journal: Journal) => journal.settings.get('sessionQuestions');

/** Which extra questions each game gets when a session ends. See session-questions.ts. */
export const useSessionQuestions = () => useKept(savedSessionQuestions);

const savedCoverGlow = async (journal: Journal) => (await journal.settings.get('coverGlow')) !== 'off';

/** Whether covers in the Library glow in the color of their play state. */
export const useCoverGlow = () => useLooksOf(savedCoverGlow);

const savedShelfGlow = async (journal: Journal) => (await journal.settings.get('shelfGlow')) === 'on';

/** The same in the bookcase, where only a selected game glows until the player turns this on. */
export const useShelfGlow = () => useLooksOf(savedShelfGlow);

const savedConsoleJokes = async (journal: Journal) => (await journal.settings.get('consoleJokes')) !== 'off';

/** Whether boxes have the made-up names and logos for consoles. */
export function useConsoleJokes(): boolean {
  const isOn = useLooksOf(savedConsoleJokes);
  return hasConsoleJokes && isOn === true;
}

/** The three settings about shelves, read together, so they never show one after another. */
const savedShelves = async ({ settings }: Journal) => {
  const [look, sections, names] = await Promise.all([
    settings.get('shelfLook'),
    settings.get('shelfSections'),
    settings.get('shelfNames'),
  ]);
  return { look: toShelfLook(look), hasSections: sections !== 'off', hasNames: names !== 'off' };
};

/** How the shelves on Home look, whether genres divide them, and whether titles are on their boards. */
export const useShelfStyle = () => useLooksOf(savedShelves);

/** When a game that was put down shows that a swipe turns it. */
export const turnHints = { few: 'First few times', always: 'Every time', never: 'Never' } as const;
export type TurnHints = keyof typeof turnHints;
/** Seen this often, or swiped once, it is known. */
export const enoughHints = 3;

const savedTurnHint = async ({ settings }: Journal) => {
  const [saved, seen] = await Promise.all([settings.get('turnHint'), settings.get('turnHintsSeen')]);
  const when: TurnHints = saved !== null && Object.hasOwn(turnHints, saved) ? (saved as TurnHints) : 'few';
  return { when, seen: Number(seen) || 0 };
};

export const useTurnHints = () => useLooksOf(savedTurnHint);

const savedShelfMatches = async (journal: Journal) => (await journal.settings.get('shelfMatches')) === 'on';

/** Whether a game that is dropped between two others stands the way they do. */
export const useShelfMatches = () => useLooksOf(savedShelfMatches) ?? false;

const savedCoverPercent = async (journal: Journal) => (await journal.settings.get('coverPercent')) === 'on';

/** Whether covers show a rating as a percentage. Everywhere else it is stars. */
export const useCoverPercent = () => useLooksOf(savedCoverPercent) ?? false;

const savedPlayerOn = async (journal: Journal) => (await journal.settings.get('player')) !== 'off';

/** Whether the pixel player, levels and badges show. Finished games count either way. */
export const usePlayerOn = () => useKept(savedPlayerOn) ?? true;

const savedName = async (journal: Journal) => (await journal.settings.get('profileName')) ?? '';

/** What the player calls themselves. Empty when they didn't say. */
export const useProfileName = () => useKept(savedName);

const savedBuzz = async (journal: Journal) => (await journal.settings.get('buzz')) !== 'off';

const savedAlbum = async (journal: Journal) => (await journal.settings.get('photoAlbum')) === 'on';

/** Whether new pictures go to an album in the iPhone's Photos too. */
export const usePhotoAlbum = () => useKept(savedAlbum);

/** Whether the phone buzzes a little when something is held or ticked. */
export const useBuzz = () => useKept(savedBuzz);

const savedSounds = async (journal: Journal) => (await journal.settings.get('sounds')) !== 'off';

/** Whether handling things makes a soft sound. */
export const useSoundsOn = () => useKept(savedSounds);

const savedTrashBin = async (journal: Journal) => (await journal.settings.get('trashBin')) === 'on';

/** Whether a trash bin shows while something is dragged. */
export const useTrashBinOn = () => useKept(savedTrashBin);

const savedCaseSound = async (journal: Journal) => toCaseSound(await journal.settings.get('caseSound'));

/** Which recording the case of a game opens and shuts with. */
export const useCaseSound = () => useKept(savedCaseSound);

const savedTimed = async (journal: Journal) => (await journal.settings.get('timer')) !== 'off';

/** Whether sessions are timed. */
export const useTimed = () => useKept(savedTimed);

const savedStaysOn = async (journal: Journal) => (await journal.settings.get('screenStaysOn')) === 'on';

/** Whether the screen stays on while the timer runs. */
export const useScreenStaysOn = () => useKept(savedStaysOn);

const savedRest = async (journal: Journal) => toRestTime(await journal.settings.get('focusRest'));

/** How long the buttons of Focus Mode stay without a touch. */
export const useFocusRest = () => useKept(savedRest);

const savedOutside = async ({ settings }: Journal) => ({
  island: (await settings.get('islandTimer')) !== 'off',
  named: (await settings.get('namedWhenLocked')) === 'on',
});

/** Whether the timer shows outside the app, and whether the game's name shows on a locked phone. */
export const useOutside = () => useKept(savedOutside);

const savedGameList = async (journal: Journal) => (await journal.settings.get('gameList')) !== 'off';

/** Whether the library shows next to an open game, where there is room. */
export const useGameList = () => useKept(savedGameList);

const savedTimeline = async ({ settings }: Journal) => ({
  isNewest: (await settings.get('timelineOrder')) !== 'oldest',
  isSideways: (await settings.get('timelineView')) === 'sideways',
});

/** Whether a timeline starts with the last day, and whether it runs from left to right. */
export const useTimelineLook = () => useKept(savedTimeline);

const savedScripts = async (journal: Journal) => (await journal.settings.get('scripts')) === 'on';

/** Whether games have a Script tab. */
export const useScripts = () => useKept(savedScripts);

const savedScriptChoices = async ({ settings }: Journal) => ({
  speed: toTalkSpeed(await settings.get('scriptSpeed')),
  length: toScriptLength(await settings.get('scriptLength')),
  leavesOut: toLeftOutOfScript(await settings.get('scriptLeavesOut')),
});

/** How fast the player talks, how long a script should get, and what stays out of its file. */
export const useScriptChoices = () => useKept(savedScriptChoices);
