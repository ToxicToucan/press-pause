import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { AppState } from 'react-native';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';

import { hasConsoleJokes } from '@/config/console-names';
import { toShelfLook } from '@/domain/shelves/bookcase';
import type { PageColors } from '@/domain/games/game';
import { toLeftOut } from '@/domain/pictures/friend-picture';
import type { HideableKind, HideableRecords } from '@/domain/journal/hidden';
import { isSame } from '@/domain/basics/same';
import { layoutChoices, readOwnLayouts, startingLayout } from '@/domain/games/layouts';
import { toLibraryOrder, toLibrarySort, toNowPicked } from '@/domain/games/library';
import { toListenMode } from '@/domain/listen/narration';
import { toSayAs, toVoiceSpeed, type VoiceChoice } from '@/domain/listen/voice';
import { isScale, type Scale } from '@/domain/games/score';
import { toSections } from '@/domain/games/sections';
import { toCaseSound } from '@/domain/app/sounds';
import { toYears } from '@/domain/games/year';
import { autoCopies } from './auto-copies';
import { safetyCopies } from './backup-files';
import { followJournal } from './glance';
import { followVault } from './vault';
import { dropOldVoices } from './voice-files';
import { openExpoDriver } from '@/storage/expo-driver';
import { toLeftOut as toLeftOutOfScript, toScriptLength, toTalkSpeed } from '@/domain/writing/script';
import { sampleVersion } from '@/storage/sample';
import { openJournal, type Journal } from '@/storage/journal';
import { timelineOf } from '@/storage/timeline';
import { toThemeChoice } from '@/theme';

export const JournalContext = createContext<Journal | null>(null);

const openOnDevice = async () => {
  const journal = await openJournal(
    await openExpoDriver(),
    {
      now: () => new Date(),
      newId: randomUUID,
      digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
    },
    async () => autoCopies()?.make('update'),
  );
  // The app may have stopped in the middle of a restore. The journal is whole either way.
  await journal.backup.settle(safetyCopies).catch(() => undefined);
  try {
    dropOldVoices();
  } catch {
    // They are in the cache, so iOS clears them.
  }
  return journal;
};

/** The first pages are open by then, and a copy takes the storage for a moment. */
const copyWaits = 5000;

/** Makes the copy of the day soon after the app opens or comes back. One that fails is tried again next time. */
function useDailyCopy(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        Promise.resolve()
          .then(() => autoCopies()?.makeIfDue())
          .catch(() => undefined);
      }, copyWaits);
    };
    soon();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') soon();
      else clearTimeout(timer);
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [isOpen]);
}

type Props = PropsWithChildren<{
  open?: () => Promise<Journal>;
  renderError: (error: Error, retry: () => void) => ReactNode;
  onSettled?: () => void;
}>;

export function JournalProvider({ children, open = openOnDevice, renderError, onSettled }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [journal, setJournal] = useState<Journal | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let abandoned = false;
    let opened: Journal | null = null;
    open()
      .then((result) => {
        if (abandoned) return result.close();
        opened = result;
        setJournal(result);
      })
      .catch((reason: unknown) => {
        if (!abandoned) setError(reason instanceof Error ? reason : new Error(String(reason)));
      })
      .finally(() => {
        if (!abandoned) onSettled?.();
      });
    return () => {
      abandoned = true;
      void opened?.close();
    };
  }, [attempt, open, onSettled]);
  useDailyCopy(journal !== null);
  useEffect(() => (journal ? followJournal(journal) : undefined), [journal]);
  useEffect(() => (journal ? followVault(journal) : undefined), [journal]);

  if (error) {
    return renderError(error, () => {
      setError(null);
      setAttempt((count) => count + 1);
    });
  }
  // The splash screen is still up at this point.
  if (!journal) return null;
  return <JournalContext value={journal}>{children}</JournalContext>;
}

export function useJournal(): Journal {
  const journal = use(JournalContext);
  if (!journal) throw new Error('useJournal needs a JournalProvider above it.');
  return journal;
}

type Known = {
  /** The last answers. A save empties it, so what is in it is never out of date. */
  answers: Map<unknown, unknown>;
  /** The same, kept through a save, for how things look. */
  last: Map<unknown, unknown>;
  /** What is being read right now. */
  asked: Map<unknown, Promise<unknown>>;
};
const knownOf = new WeakMap<Journal, Known>();

function knownOfJournal(journal: Journal): Known {
  let known = knownOf.get(journal);
  if (!known) {
    const fresh: Known = { answers: new Map(), last: new Map(), asked: new Map() };
    journal.onChange(() => {
      fresh.answers.clear();
      fresh.asked.clear();
    });
    knownOf.set(journal, fresh);
    known = fresh;
  }
  return known;
}

/**
 * Reads something once for everything on the screen that asks at the same time. Every cover asks for the
 * same few settings, and the storage answers one question after another.
 */
function ask<T>(journal: Journal, query: (journal: Journal) => Promise<T>, key: unknown): Promise<T> {
  if (key === undefined) return query(journal);
  const { answers, last, asked } = knownOfJournal(journal);
  const already = asked.get(key);
  if (already) return already as Promise<T>;
  const answer: Promise<T> = query(journal).then(
    (value) => {
      // After a save someone else may be asking again already.
      if (asked.get(key) === answer) {
        asked.delete(key);
        answers.set(key, value);
        last.set(key, value);
      }
      return value;
    },
    (error: unknown) => {
      if (asked.get(key) === answer) asked.delete(key);
      throw error;
    },
  );
  asked.set(key, answer);
  return answer;
}

/**
 * Runs a query and runs it again after every save. `undefined` means loading.
 * A failed read is thrown to the nearest error screen. Memoize `query`.
 * With a `key`, the answer is there at once on the next page that asks. Leave the key out when
 * the answer depends on the time, on what is hidden, or on something saved with `quietTransaction`.
 * With `staysShown`, what mounts right after a save starts with the answer from before it.
 */
export function useJournalQuery<T>(
  query: (journal: Journal) => Promise<T>,
  key?: unknown,
  staysShown = false,
): T | undefined {
  const journal = useJournal();
  const [state, setState] = useState<{ query: unknown; value?: T; error?: unknown } | undefined>(() => {
    const { answers, last } = knownOfJournal(journal);
    const known = staysShown ? last : answers;
    return key !== undefined && known.has(key) ? { query, value: known.get(key) as T } : undefined;
  });

  useEffect(() => {
    let latest = 0;
    let stopped = false;
    const refresh = () => {
      const request = ++latest;
      const isCurrent = () => !stopped && request === latest;
      ask(journal, query, key).then(
        (value) => {
          if (!isCurrent()) return;
          // A save changes little, so most of the page has nothing to draw again.
          setState((before) =>
            before && before.query === query && !before.error && isSame(before.value, value)
              ? before
              : { query, value },
          );
        },
        (error: unknown) => isCurrent() && setState({ query, error }),
      );
    };
    refresh();
    const unsubscribe = journal.onChange(refresh);
    return () => {
      stopped = true;
      unsubscribe();
    };
  }, [journal, query, key]);

  // Ignore a result that belongs to the previous game.
  if (state?.query !== query) return undefined;
  if (state.error) throw state.error;
  return state.value;
}

/** For a query that never changes, which is its own key. */
const useKept = <T,>(query: (journal: Journal) => Promise<T>) => useJournalQuery(query, query);
/** The same for how things look, or a box that gets a new place on its shelf changes its looks for a moment. */
const useLooksOf = <T,>(query: (journal: Journal) => Promise<T>) => useJournalQuery(query, query, true);

const listGames = (journal: Journal) => journal.games.list();

export const useGames = () => useKept(listGames);

const listTrash = (journal: Journal) => journal.trash.list();

/** Everything deleted that can still come back. */
export const useTrash = () => useJournalQuery(listTrash);

const lastBackup = (journal: Journal) => journal.settings.get('lastBackup');

/** When the last backup file was made. Null before the first one. */
export const useLastBackup = () => useKept(lastBackup);

const countHidden = (journal: Journal) => journal.hidden.count();

export const useHiddenCount = () => useJournalQuery(countHidden);

/** What is hidden about one thing. Null when nothing ever was. */
export const useHidden = (kind: HideableKind, id: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.hidden.find(kind, id), [kind, id]));

const reveal: {
  [K in HideableKind]: (journal: Journal, record: HideableRecords[K]) => Promise<HideableRecords[K] | null>;
} = {
  entry: ({ entries }, { id }) => entries.reveal(id),
  person: ({ people }, { gameId, id }) => people.reveal(gameId, id),
  place: ({ places }, { gameId, id }) => places.reveal(gameId, id),
  session: ({ sessions }, { id }) => sessions.reveal(id),
  photo: ({ photos }, { id }) => photos.reveal(id),
  map: ({ maps }, { id }) => maps.reveal(id),
  connection: ({ connections }, { id }) => connections.reveal(id),
  achievement: ({ achievements }, { id }) => achievements.reveal(id),
  link: ({ links }, { id }) => links.reveal(id),
};

/**
 * A record that can show its hidden parts while this page is open. Nothing hidden
 * is read before the player asks. Leaving the page hides it again.
 */
export function useRevealed<K extends HideableKind>(kind: K, record: HideableRecords[K] | null | undefined) {
  const [open, setOpen] = useState<string | null>(null);
  const [id, gameId] = [record?.id, record?.gameId];
  // Hiding something else about it closes it again.
  const key = `${id}/${record?.hidden.join()}`;
  const isOpen = id !== undefined && open === key;
  const whole = useJournalQuery(
    useCallback(
      async (journal: Journal) =>
        isOpen ? reveal[kind](journal, { id, gameId } as HideableRecords[K]) : null,
      [isOpen, kind, id, gameId],
    ),
  );
  return {
    /** `undefined` for the moment it takes to read the rest. */
    record: isOpen && record && record.hidden.length > 0 ? whole : record,
    isOpen,
    show: () => setOpen(key),
    hideAgain: () => setOpen(null),
  };
}

export type Revealed<K extends HideableKind> = ReturnType<typeof useRevealed<K>>;

export const useEntries = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.entries.list(gameId), [gameId]),
    `entries/${gameId}`,
  );

const listPinned = (journal: Journal) => journal.entries.listPinned();

export const usePinned = () => useKept(listPinned);

const listTodos = (journal: Journal) => journal.entries.listTodos();

/** The open to-dos of every game. */
export const useTodos = () => useKept(listTodos);

export const useEntry = (id: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.entries.find(id), [id]));

export const usePlaces = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.places.list(gameId), [gameId]),
    `places/${gameId}`,
  );

export const usePeople = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.people.list(gameId), [gameId]),
    `people/${gameId}`,
  );

export const useOwnTabs = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.ownTabs.list(gameId), [gameId]),
    `ownTabs/${gameId}`,
  );

/** Tabs the player made for other games. */
export const useTabIdeas = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.ownTabs.fromOtherGames(gameId), [gameId]));

export const useSessions = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.sessions.list(gameId), [gameId]),
    `sessions/${gameId}`,
  );

/** Where the player said they were going, newest first. What a session says is with that session. */
export const useGoings = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.goings.list(gameId), [gameId]),
    `goings/${gameId}`,
  );

/** What the player said each item is not for. */
export const useNotHere = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.goings.notHere(gameId), [gameId]),
    `notHere/${gameId}`,
  );

export const useSession = (id: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.sessions.find(id), [id]));

export const usePlayTime = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.playTime.find(gameId), [gameId]),
    `playTime/${gameId}`,
  );

/** Read again after every save only, so a form keeps the time it opened with. */
export const useSittingMinutes = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.playTime.sittingMinutes(gameId), [gameId]));

const openGames = (journal: Journal) => journal.playTime.openGames();

/** The ids of games with a session that hasn't ended, newest first. */
export const useOpenSessions = () => useKept(openGames);

const listDays = async ({ playTime }: Journal) => ({
  spent: await playTime.listSpent(),
  finishes: await playTime.listFinished(),
  beaten: await playTime.listBeaten(),
});

const readPlayed = (journal: Journal) => journal.years.read();

/** What tells in which months each game was played. */
export const usePlayedData = () => useKept(readPlayed);

/** The games of every year, newest year first. The made-up game only shows while there is nothing else. */
export function usePlayedYears() {
  const games = useGames();
  const data = usePlayedData();
  const sample = useSampleGame();
  return useMemo(() => {
    if (!games || !data || sample === undefined) return undefined;
    const own = toYears(
      games.filter(({ id }) => id !== sample?.id),
      data,
    );
    if (own.size > 0 || !sample) return { years: own, isSample: false };
    return { years: toYears(games, data), isSample: true };
  }, [games, data, sample]);
}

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

/** Every piece of play time that has a day, every day a game was finished, and the beaten games. */
export const usePlayedDays = () => useJournalQuery(listDays);

const runningGame = (journal: Journal) => journal.playTime.running();

/** The one game whose timer is on. */
export const useRunningGame = () => useKept(runningGame);

const savedTheme = async (journal: Journal) => toThemeChoice(await journal.settings.get('theme'));

export const useSavedTheme = () => useKept(savedTheme);

const savedEasyText = async (journal: Journal) => (await journal.settings.get('easyText')) === 'on';

/** Whether notes and lists use the plainer font. */
export const useEasyText = () => useLooksOf(savedEasyText);

/** Covers, or a plain list. */
export type LibraryView = 'covers' | 'list';

const savedLibraryView = async (journal: Journal): Promise<LibraryView> =>
  (await journal.settings.get('libraryView')) === 'list' ? 'list' : 'covers';

export const useLibraryView = () => useKept(savedLibraryView);

const savedLibrarySort = async (journal: Journal) => toLibrarySort(await journal.settings.get('librarySort'));

export const useLibrarySort = () => useKept(savedLibrarySort);

const savedLibraryOrder = async (journal: Journal) =>
  toLibraryOrder(await journal.settings.get('libraryOrder'));

/** The IDs of the games in the player's own order, for the sort called Custom. */
export const useLibraryOrder = () => useKept(savedLibraryOrder);

const readShelved = async (journal: Journal) => {
  const [games, sort, order] = await Promise.all([
    ask(journal, listGames, listGames),
    ask(journal, savedLibrarySort, savedLibrarySort),
    ask(journal, savedLibraryOrder, savedLibraryOrder),
  ]);
  return { games, sort, order };
};

/** The games and how they are sorted, always from the same moment. One after the other, a dropped game would be in a wrong place first. */
export const useShelvedGames = () => useKept(readShelved);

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
});

/** The voice Listen uses, its speed, how to say some words, and whether a better voice was offered. */
export const useVoiceChoice = () => useKept(savedVoiceChoice);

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

const listPlacements = (journal: Journal) => journal.shelves.list();

/** How games stand on each shelf, where that isn't as a cover in the usual order. */
export const usePlacements = () => useKept(listPlacements);

const savedCoverPercent = async (journal: Journal) => (await journal.settings.get('coverPercent')) === 'on';

/** Whether covers show a rating as a percentage. Everywhere else it is stars. */
export const useCoverPercent = () => useLooksOf(savedCoverPercent) ?? false;

const savedPlayerOn = async (journal: Journal) => (await journal.settings.get('player')) !== 'off';

/** Whether the pixel player, levels and badges show. Finished games count either way. */
export const usePlayerOn = () => useKept(savedPlayerOn) ?? true;

const playerRecord = (journal: Journal) => journal.player.read();

/** How the player looks, the games they finished and their badges. */
export const usePlayerRecord = () => useKept(playerRecord);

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

const savedOutside = async ({ settings }: Journal) => ({
  island: (await settings.get('islandTimer')) !== 'off',
  named: (await settings.get('namedWhenLocked')) === 'on',
});

/** Whether the timer shows outside the app, and whether the game's name shows on a locked phone. */
export const useOutside = () => useKept(savedOutside);

const savedGameList = async (journal: Journal) => (await journal.settings.get('gameList')) !== 'off';

/** Whether the library shows next to an open game, where there is room. */
export const useGameList = () => useKept(savedGameList);

const lastGame = async (journal: Journal) => {
  const id = await journal.settings.get('lastGame');
  return id ? journal.games.find(id) : null;
};

/** The game whose page was open last, while it is in the library. */
export const useLastGame = () => useKept(lastGame);

const sampleGame = async (journal: Journal) => {
  const id = await journal.settings.get('sampleGame');
  const game = id && (await journal.games.find(id));
  if (!game) return null;
  const isOld = Number((await journal.settings.get('sampleVersion')) ?? 1) < sampleVersion;
  return { ...game, isOld };
};

/** The made-up game from the More page, while it is in the library. An old one lacks the newest examples. */
export const useSampleGame = () => useKept(sampleGame);

/** Every playthrough of a game, oldest first. */
export const useRuns = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.playthroughs.list(gameId), [gameId]),
    `runs/${gameId}`,
  );

export const useGame = (id: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.games.find(id), [id]),
    `game/${id}`,
  );

const searchRecords = (journal: Journal) => journal.search.records();

/** Everything that can be searched, read again after each save. */
export const useSearchRecords = () => useJournalQuery(searchRecords);

export const usePhotos = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.photos.list(gameId), [gameId]),
    `photos/${gameId}`,
  );

export const useMaps = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.maps.list(gameId), [gameId]),
    `maps/${gameId}`,
  );

/** `opened` is someone whose hidden connections the player asked to see. */
export const useConnections = (gameId: string, opened?: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.connections.list(gameId, opened), [gameId, opened]),
  );

/** Whose cards are on the board, and where. */
export const useBoard = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.connections.board(gameId), [gameId]));

/** The player's own achievements in this playthrough. */
export const useAchievements = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.achievements.list(gameId), [gameId]),
    `achievements/${gameId}`,
  );

/** What the player thought of the game at different times, in this playthrough. */
export const useThoughts = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.reviews.list(gameId), [gameId]),
    `reviews/${gameId}`,
  );

/** Everything that happened in the game, day by day. Null when it is gone. */
export const useTimeline = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => timelineOf(journal, gameId), [gameId]),
    `timeline/${gameId}`,
  );

const newestFirst = async (journal: Journal) => (await journal.settings.get('timelineOrder')) !== 'oldest';

/** Whether a timeline starts with the last day. */
export const useNewestFirst = () => useKept(newestFirst);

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

/** The open script of a game, or the one with `partId` in it, and what is saved for it. Notepad mode writes in it, so it is always read fresh. */
export const useScript = (gameId: string, partId?: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.scripts.find(gameId, partId), [gameId, partId]),
  );

const photoRoom = (journal: Journal) => journal.photos.room();

export const usePhotoRoom = () => useJournalQuery(photoRoom);

const storedPictures = (journal: Journal) => journal.photos.stored();

export const useStoredPictures = () => useJournalQuery(storedPictures);

const listThoughts = (journal: Journal) => journal.inbox.list();

export const useInbox = () => useKept(listThoughts);

const countPages = (journal: Journal) => journal.pages.count();

/** How many pages each game has in Notepad mode. */
export const usePageCounts = () => useKept(countPages);

/** The free page of a game. It is saved with every letter and no screen hears of that, so it is always read fresh. */
export const useNotes = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.games.findNotes(gameId), [gameId]));

const listCollections = (journal: Journal) => journal.collections.list();

export const useCollections = () => useKept(listCollections);

export const useCopies = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.games.listCopies(gameId), [gameId]),
    `copies/${gameId}`,
  );

/** What the buttons of a game do. Empty when nothing is written. */
export const useControls = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.games.findControls(gameId), [gameId]),
    `controls/${gameId}`,
  );

export const useLinks = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.links.list(gameId), [gameId]),
    `links/${gameId}`,
  );
