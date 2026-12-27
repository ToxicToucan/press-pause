import { useState } from 'react';

import { fileAs, filedIn } from '@/domain/memo';
import { useGames, useJournal } from '@/state/journal-provider';
import type { Thought } from '@/storage/inbox';

import { Button } from './button';
import { FilingRows, type Filing } from './filing-rows';
import { Problem, useSave } from './form-screen';
import { Menu } from './menu';
import { useUndo } from './undo';
import { openRead } from './world-links';

type Props = {
  note: Thought;
  onClose: () => void;
  /** It is an entry of that game from now on. */
  onMoved?: (gameId: string, entryId: string) => void;
};

/** Gives a note its game. */
export function MoveMenu({ note, onClose, onMoved }: Props) {
  const { inbox, ownTabs } = useJournal();
  const games = useGames() ?? [];
  const offerUndo = useUndo();
  const [filing, setFiling] = useState<Filing>({ gameId: null, category: 'note' });
  const { saving, problem, run } = useSave();
  const game = games.find(({ id }) => id === filing.gameId);
  return (
    <Menu title="Move to a game" onClose={onClose}>
      <FilingRows filing={filing} onChange={(part) => setFiling({ ...filing, ...part })} mustPick />
      <Problem text={problem} />
      <Button
        label="Move"
        disabled={saving || !game}
        onPress={() =>
          void run(async () => {
            if (!game) return;
            const own = await ownTabs.list(game.id);
            const entryId = await inbox.move(note.id, game.id, fileAs(filing.category, own));
            offerUndo(
              `Moved to ${game.title}, ${filedIn(filing.category, own)}`,
              () => inbox.undoMove(note.id, entryId),
              // Notepad mode shows it already.
              onMoved ? undefined : { open: () => openRead({ id: game.id, entry: entryId }) },
            );
            onClose();
            onMoved?.(game.id, entryId);
          })
        }
      />
    </Menu>
  );
}
