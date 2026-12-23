import { useState } from 'react';

import type { Game } from '@/domain/game';
import { useGames, useJournal, useOpenSessions } from '@/state/journal-provider';

import { Chip, Chips } from './chip';
import { useEndSession } from './end-session';
import { writeEntry } from './entries';
import { openGame } from './game-card';
import { Menu } from './menu';
import { startSession } from './session-button';
import { openRecap } from './session-list';
import { sessionWords } from './session-words';
import { StatusChoices, useStatusChange } from './status-menu';
import { useUndo } from './undo';

/** The actions for a game in a list. Show `menu` on the page and call `open` from each game. */
export function useGameMenu() {
  const { games } = useJournal();
  const offerUndo = useUndo();
  const changeStatus = useStatusChange();
  const endSession = useEndSession();
  const open = useOpenSessions();
  // Taking a game out and back again keeps its place in line.
  const queueNow = (useGames() ?? [])
    .filter(({ queuePosition }) => queuePosition !== null)
    .sort((a, b) => (a.queuePosition ?? 0) - (b.queuePosition ?? 0))
    .map(({ id }) => id);
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);

  async function change(message: string, save: () => Promise<unknown>, undo: () => Promise<unknown>) {
    try {
      await save();
      offerUndo(message, undo);
    } catch {
      setFailed(true);
    }
  }

  function itemsFor({ id, title, archivedAt }: Game) {
    const archived = Boolean(archivedAt);
    return [
      { label: 'Open', onPress: () => openGame(id) },
      { label: 'Recap', onPress: () => openRecap(id) },
      { label: '+ Note', onPress: () => writeEntry({ id, kind: 'note' }) },
      open?.includes(id)
        ? { label: sessionWords.end, onPress: () => void endSession(id) }
        : { label: sessionWords.start, onPress: () => startSession(id) },
      {
        label: archived ? 'Bring back' : 'Archive',
        onPress: () =>
          change(
            archived ? `Brought back ${title}` : `Archived ${title}`,
            () => games.setStatus(id, { archived: !archived }),
            () => games.setStatus(id, { archived }),
          ),
      },
      {
        label: 'Delete',
        onPress: () =>
          change(
            `Deleted ${title}`,
            () => games.remove(id),
            () => games.restore(id),
          ),
      },
    ];
  }

  function choicesFor(shown: Game) {
    const { id, title, favorite, playState } = shown;
    const queued = shown.queuePosition !== null;
    const close = () => setGame(null);
    return (
      <>
        <StatusChoices
          value={playState}
          onChange={(next) => {
            close();
            changeStatus(shown, next).catch(() => setFailed(true));
          }}
        />
        <Chips>
          <Chip
            role="checkbox"
            label="Favorite"
            selected={favorite}
            onPress={() => {
              close();
              void change(
                favorite ? `Removed ${title} from favorites` : `Added ${title} to favorites`,
                () => games.setStatus(id, { favorite: !favorite }),
                () => games.setStatus(id, { favorite }),
              );
            }}
          />
          <Chip
            role="checkbox"
            label="Up next"
            selected={queued}
            onPress={() => {
              close();
              void change(
                queued ? `Took ${title} out of Up next` : `Added ${title} to Up next`,
                () => games.setQueued(id, !queued),
                () => (queued ? games.saveQueue(queueNow) : games.setQueued(id, false)),
              );
            }}
          />
        </Chips>
      </>
    );
  }

  return {
    open: (next: Game) => {
      setFailed(false);
      setGame(next);
    },
    failed,
    menu: game && (
      <Menu title={game.title} items={itemsFor(game)} onClose={() => setGame(null)}>
        {choicesFor(game)}
      </Menu>
    ),
  };
}
