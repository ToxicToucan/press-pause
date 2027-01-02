/**
 * Hooks for what is in the journal: `useGames`, `useEntries` and the like. Each is one line around
 * `useJournalQuery`, so a page reads what it needs in plain words. Hooks for settings are in
 * preferences.ts.
 */

import { useCallback, useMemo, useState } from 'react';

import { inTitleOrder } from '@/domain/basics/order';
import { nowPlaying, toNowPicked } from '@/domain/games/library';
import { readPenCase } from '@/domain/sketch/sketch';
import type { HideableKind, HideableRecords } from '@/domain/journal/hidden';
import { linesOf } from '@/domain/journal/controls';
import { aboutControls, photosAbout } from '@/domain/pictures/photo';
import { toYears } from '@/domain/games/year';
import { sampleVersion } from '@/storage/sample';
import type { Journal } from '@/storage/journal';
import { timelineOf } from '@/storage/timeline';

import { ask, useJournalQuery, useKept } from './journal-query';
import { savedLibraryOrder, savedLibrarySort } from './preferences';

const listGames = (journal: Journal) => journal.games.list();

export const useGames = () => useKept(listGames);

const listTrash = (journal: Journal) => journal.trash.list();

/** Everything deleted that can still come back. */
export const useTrash = () => useJournalQuery(listTrash);

const lastBackup = (journal: Journal) => journal.settings.get('lastBackup');

/** When the last backup file was made. Null before the first one. */
export const useLastBackup = () => useKept(lastBackup);

const pdfRoom = (journal: Journal) => journal.backup.pdfRoom();

/** How many PDFs of manuals and guides are on this device, and how large they are. Null where none are kept. */
export const usePdfRoom = () => useJournalQuery(pdfRoom);

const journalCounts = (journal: Journal) => journal.backup.counts();

/** How much is in the journal, counted the way a backup is. */
export const useJournalCounts = () => useJournalQuery(journalCounts);

const syncLink = async (journal: Journal) => (await journal.sync.link()) !== null;

/** Whether this device syncs with others. */
export const useSyncLink = () => useKept(syncLink);

const countKept = (journal: Journal) => journal.sync.countKept();
const listKept = (journal: Journal) => journal.sync.kept();

/** Words that were written on two devices at once, and wait for the player to pick. */
export const useKeptCount = () => useKept(countKept);
export const useKeptVersions = () => useJournalQuery(listKept);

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
  event: ({ events }, { id }) => events.reveal(id),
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

/** The drawings of a game, small. */
export const useSketches = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.sketches.list(gameId), [gameId]),
    `sketches/${gameId}`,
  );

/** The whole drawings of one note. Only for a note with nothing hidden, or once the player asked. */
export const useNoteSketches = (entryId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.sketches.reveal(entryId), [entryId]));

const savedPenCase = async (journal: Journal) => readPenCase(await journal.settings.get('pen'));

/** The pen, the paper and whether there is a Pencil, as they were left. */
export const usePenCase = () => useKept(savedPenCase);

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
export const useRuledOutUses = (gameId: string) =>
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

/** Every piece of play time that has a day, every day a game was finished, and the beaten games. */
export const usePlayedDays = () => useJournalQuery(listDays);

const runningGame = (journal: Journal) => journal.playTime.running();

/** The one game whose timer is on. */
export const useRunningGame = () => useKept(runningGame);

/**
 * The games and the order they are in, as one answer. Read apart, a game could jump to its place a moment
 * later.
 */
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

const listPlacements = (journal: Journal) => journal.shelves.list();

/** How games stand on each shelf, where that isn't as a cover in the usual order. */
export const usePlacements = () => useKept(listPlacements);

const playerRecord = (journal: Journal) => journal.player.read();

/** How the player looks, the games they finished and their badges. */
export const usePlayerRecord = () => useKept(playerRecord);

const lastGame = async (journal: Journal) => {
  const id = await journal.settings.get('lastGame');
  return id ? journal.games.find(id) : null;
};

/** The game whose page was open last, while it is in the library. */
export const useLastGame = () => useKept(lastGame);

/** The game that stands beside the console on Home: the one that runs, or else what is played now. */
export const gameOnStand = async (journal: Journal) => {
  const [all, running, open, picked] = await Promise.all([
    journal.games.list(),
    journal.playTime.running(),
    journal.playTime.openGames(),
    journal.settings.get('nowPicked'),
  ]);
  return nowPlaying(all, running?.gameId, open, toNowPicked(picked), true)[0] ?? null;
};

/** The game that is being played, as it is on the stand of Home. */
export const useGameOnStand = () => useKept(gameOnStand);

/** The sample game, if it is still here, and whether a newer one can be offered. */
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

/** What the player put on the timelines of this playthrough. */
export const useEvents = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.events.list(gameId), [gameId]),
    `events/${gameId}`,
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

/** How the play state of a game changed, newest first. */
export const useStateHistory = (gameId: string) =>
  useJournalQuery(
    useCallback(
      async (journal: Journal) =>
        (await journal.games.listStateChanges()).filter((change) => change.gameId === gameId).reverse(),
      [gameId],
    ),
    `states/${gameId}`,
  );

/** The open script of a game, or the one with `partId` in it, and what is saved for it. Notepad mode writes in it, so it is always read fresh. */
export const useScript = (gameId: string, partId?: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.scripts.find(gameId, partId), [gameId, partId]));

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

/** Whether there is anything about the buttons: words or a photo. Undefined while it loads. */
export function useHasControls(gameId: string): boolean | undefined {
  const words = useControls(gameId);
  const photos = usePhotos(gameId);
  if (words === undefined || !photos) return undefined;
  return linesOf(words).length > 0 || photosAbout(photos, aboutControls).length > 0;
}

/** What the game is about. Read by itself, so lists of games stay light. */
export const useDescription = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.games.findDescription(gameId), [gameId]),
    `description/${gameId}`,
  );

const listUndescribed = (journal: Journal) => journal.games.listUndescribed();

/** The player's own games without a description, by title. */
export function useUndescribed() {
  const games = useGames();
  const ids = useJournalQuery(listUndescribed, 'undescribed');
  const sample = useSampleGame();
  return useMemo(() => {
    if (!games || !ids || sample === undefined) return undefined;
    const missing = new Set(ids);
    return games
      .filter(({ id }) => missing.has(id) && id !== sample?.id)
      .sort((a, b) => inTitleOrder(a.title, b.title));
  }, [games, ids, sample]);
}

export const useLinks = (gameId: string) =>
  useJournalQuery(
    useCallback((journal: Journal) => journal.links.list(gameId), [gameId]),
    `links/${gameId}`,
  );
