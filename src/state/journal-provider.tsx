import { randomUUID } from 'expo-crypto';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';

import { toLibrarySort } from '@/domain/library';
import { toSections } from '@/domain/sections';
import { openExpoDriver } from '@/storage/expo-driver';
import { openJournal, type Journal } from '@/storage/journal';
import { toThemeChoice } from '@/theme';

const JournalContext = createContext<Journal | null>(null);

const openOnDevice = async () =>
  openJournal(await openExpoDriver(), { now: () => new Date(), newId: randomUUID });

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

/**
 * Runs a query and runs it again after every save. `undefined` means loading.
 * A failed read is thrown to the nearest error screen. Memoize `query`.
 */
function useJournalQuery<T>(query: (journal: Journal) => Promise<T>): T | undefined {
  const journal = useJournal();
  const [state, setState] = useState<{ query: unknown; value?: T; error?: unknown }>();

  useEffect(() => {
    let latest = 0;
    let stopped = false;
    const refresh = () => {
      const request = ++latest;
      const isCurrent = () => !stopped && request === latest;
      query(journal).then(
        (value) => isCurrent() && setState({ query, value }),
        (error: unknown) => isCurrent() && setState({ query, error }),
      );
    };
    refresh();
    const unsubscribe = journal.onChange(refresh);
    return () => {
      stopped = true;
      unsubscribe();
    };
  }, [journal, query]);

  // Ignore a result that belongs to the previous game.
  if (state?.query !== query) return undefined;
  if (state.error) throw state.error;
  return state.value;
}

const listGames = (journal: Journal) => journal.games.list();

export const useGames = () => useJournalQuery(listGames);

const listDeletedGames = (journal: Journal) => journal.games.listDeleted();

export const useDeletedGames = () => useJournalQuery(listDeletedGames);

export const useEntries = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.entries.list(gameId), [gameId]));

export const usePinned = () =>
  useJournalQuery(useCallback((journal: Journal) => journal.entries.listPinned(), []));

export const useEntry = (id: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.entries.find(id), [id]));

export const usePlaces = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.places.list(gameId), [gameId]));

export const usePeople = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.people.list(gameId), [gameId]));

export const useSessions = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.sessions.list(gameId), [gameId]));

export const useSession = (id: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.sessions.find(id), [id]));

export const usePlayTime = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.playTime.find(gameId), [gameId]));

/** Read again after every save only, so a form keeps the time it opened with. */
export const useSittingMinutes = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.playTime.sittingMinutes(gameId), [gameId]));

const runningGame = (journal: Journal) => journal.playTime.running();

/** The one game whose timer is on. */
export const useRunningGame = () => useJournalQuery(runningGame);

const savedTheme = async (journal: Journal) => toThemeChoice(await journal.settings.get('theme'));

export const useSavedTheme = () => useJournalQuery(savedTheme);

/** Covers, or a plain list. */
export type LibraryView = 'covers' | 'list';

const savedLibraryView = async (journal: Journal): Promise<LibraryView> =>
  (await journal.settings.get('libraryView')) === 'list' ? 'list' : 'covers';

export const useLibraryView = () => useJournalQuery(savedLibraryView);

const savedLibrarySort = async (journal: Journal) => toLibrarySort(await journal.settings.get('librarySort'));

export const useLibrarySort = () => useJournalQuery(savedLibrarySort);

/** How a game's picture shows on its page. */
export const gamePictures = { banner: 'Banner', backdrop: 'Backdrop', both: 'Both' } as const;
export type GamePicture = keyof typeof gamePictures;

const savedGamePicture = async (journal: Journal): Promise<GamePicture> => {
  const saved = await journal.settings.get('gamePicture');
  return saved !== null && saved in gamePictures ? (saved as GamePicture) : 'banner';
};

export const useGamePicture = () => useJournalQuery(savedGamePicture);

const savedSections = async (journal: Journal) => toSections(await journal.settings.get('gameSections'));

/** The parts of a game's page, for every game that has no arrangement of its own. */
export const useSections = () => useJournalQuery(savedSections);

const savedCoverGlow = async (journal: Journal) => (await journal.settings.get('coverGlow')) !== 'off';

/** Whether covers in the Library glow in the color of their play state. */
export const useCoverGlow = () => useJournalQuery(savedCoverGlow);

const sampleGame = async (journal: Journal) => {
  const id = await journal.settings.get('sampleGame');
  return id ? journal.games.find(id) : null;
};

/** The made-up game from the More page, while it is in the library. */
export const useSampleGame = () => useJournalQuery(sampleGame);

export const useGame = (id: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.games.find(id), [id]));

const searchRecords = (journal: Journal) => journal.search.records();

/** Everything that can be searched, read again after each save. */
export const useSearchRecords = () => useJournalQuery(searchRecords);

export const usePhotos = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.photos.list(gameId), [gameId]));

const photoRoom = (journal: Journal) => journal.photos.room();

export const usePhotoRoom = () => useJournalQuery(photoRoom);

const listThoughts = (journal: Journal) => journal.inbox.list();

export const useInbox = () => useJournalQuery(listThoughts);

const listCollections = (journal: Journal) => journal.collections.list();

export const useCollections = () => useJournalQuery(listCollections);

export const useCopies = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.games.listCopies(gameId), [gameId]));

export const useLinks = (gameId: string) =>
  useJournalQuery(useCallback((journal: Journal) => journal.links.list(gameId), [gameId]));
