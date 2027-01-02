/** Move to...: another category, or another game. */

import { useState } from 'react';

import type { Game } from '@/domain/games/game';
import { folderLabel } from '@/domain/writing/notepad';
import { fileAs, filedIn } from '@/domain/writing/memo';
import { useJournal } from '@/state/journal-context';
import { useGames } from '@/state/records';
import type { Thought } from '@/storage/inbox';
import { Button } from '@/components/ui/button';
import { Problem, useSave } from '@/components/page/form-screen';
import { Menu } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';

import { FilingRows, type Filing } from './filing-rows';
import { withSpots } from './may-help';
import { openRead } from './game-routes';

type Props = {
  note: Thought;
  onClose: () => void;
  /** It is an entry of that game from now on. */
  onMoved?: (gameId: string, entryId: string, noteId: string) => void;
};

/** Files a note without a game in one, and offers Undo. Notepad mode shows it already, so it gives `onMoved`. */
export function useGiveGame(onMoved?: Props['onMoved']) {
  const journal = useJournal();
  const { inbox, ownTabs } = journal;
  const offerUndo = useUndo();
  return async (noteId: string, game: Pick<Game, 'id' | 'title'>, category: string) => {
    const own = await ownTabs.list(game.id);
    const entryId = await inbox.move(noteId, game.id, fileAs(category, own));
    // In the folders, General is what the Notes folder holds.
    const message = `Moved to ${game.title}, ${(onMoved ? folderLabel : filedIn)(category, own)}`;
    offerUndo(
      onMoved ? message : await withSpots(message, journal, game.id, [entryId]),
      () => inbox.undoMove(noteId, entryId),
      onMoved ? undefined : { open: () => openRead({ id: game.id, entry: entryId }) },
    );
    onMoved?.(game.id, entryId, noteId);
  };
}

/** Gives a note its game. */
export function MoveMenu({ note, onClose, onMoved }: Props) {
  const games = useGames() ?? [];
  const giveGame = useGiveGame(onMoved);
  const [filing, setFiling] = useState<Filing>({ gameId: null, category: 'note' });
  const { saving, problem, run } = useSave();
  const game = games.find(({ id }) => id === filing.gameId);
  return (
    <Menu title="Move to a game" onClose={onClose}>
      <FilingRows filing={filing} onChange={(part) => setFiling({ ...filing, ...part })} mustPick />
      <Problem text={problem} />
      <Button
        label="Move"
        disabled={saving}
        why={!game && games.length > 0 && 'Pick a game first.'}
        onPress={() =>
          void run(async () => {
            if (!game) return;
            await giveGame(note.id, game, filing.category);
            onClose();
          })
        }
      />
    </Menu>
  );
}
