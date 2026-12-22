import { useState } from 'react';

import type { Game } from '@/domain/game';
import { useJournal } from '@/state/journal-provider';

import { openGame } from './game-card';
import { Menu } from './menu';
import { openRecap } from './session-list';
import { useUndo } from './undo';

/** The actions for a game in a list. Show `menu` on the page and call `open` from each game. */
export function useGameMenu() {
  const { games } = useJournal();
  const offerUndo = useUndo();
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

  function itemsFor({ id, title, favorite, archivedAt }: Game) {
    const archived = Boolean(archivedAt);
    return [
      { label: 'Open', onPress: () => openGame(id) },
      { label: 'Where was I?', onPress: () => openRecap(id) },
      {
        label: favorite ? 'Remove from favorites' : 'Add to favorites',
        onPress: () =>
          change(
            favorite ? `Removed ${title} from favorites` : `Added ${title} to favorites`,
            () => games.setStatus(id, { favorite: !favorite }),
            () => games.setStatus(id, { favorite }),
          ),
      },
      {
        label: archived ? 'Bring back from archive' : 'Archive',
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

  return {
    open: (next: Game) => {
      setFailed(false);
      setGame(next);
    },
    failed,
    menu: game && <Menu title={game.title} items={itemsFor(game)} onClose={() => setGame(null)} />,
  };
}
