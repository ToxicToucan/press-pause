/** The folder with notes that have no game yet. */

import { useState } from 'react';

import { textDocument } from '@/domain/writing/document';
import type { Game } from '@/domain/games/game';
import { titleOf } from '@/domain/writing/markdown';
import { inFolder, samePage, type PageRef, type TreePage } from '@/domain/writing/notepad';
import { useJournal } from '@/state/journal-context';
import { useInbox } from '@/state/records';
import type { Thought } from '@/storage/inbox';

import { MoveMenu, useGiveGame } from '@/components/journal/move-menu';
import { useUndo } from '@/components/ui/undo';
import { noGame, type TreeControls } from './open-state';
import { useHeldMenu } from './page-menus';
import { useTreeSource } from './tree-drag';
import { Row } from './tree-row';

/** Notes that were written down before saying which game they are about. */
export function Unfiled(props: TreeControls & { games: Game[] }) {
  const thoughts = useInbox();
  return thoughts ? <Thoughts {...props} thoughts={thoughts} /> : null;
}

/** The notes without a game. They can be dragged onto a game, or moved there through the menu. */
function Thoughts({
  games,
  thoughts,
  opened,
  unfolded,
  onFold,
  onOpen,
  onNew,
  onFiled,
}: TreeControls & { games: Game[]; thoughts: Thought[] }) {
  const { inbox } = useJournal();
  const offer = useUndo();
  const held = useHeldMenu();
  const [movingId, setMovingId] = useState<string | null>(null);
  const moving = thoughts.find(({ id }) => id === movingId);
  const giveGame = useGiveGame(onFiled);
  const isOpen = unfolded.has(noGame);
  const find = (page: PageRef | null) => thoughts.find(({ id }) => id === page?.id);
  const remove = async ({ id }: Thought): Promise<void> => {
    try {
      await inbox.remove(id);
      offer('Deleted', () => inbox.restore(id));
    } catch {
      offer("That didn't save", () => inbox.remove(id), 'Try again');
    }
  };
  const openMenu = (thought: Thought) =>
    held.open({
      title: 'Note',
      items: [
        { label: 'Move to a game', onPress: () => setMovingId(thought.id) },
        { label: 'Delete', onPress: () => void remove(thought) },
      ],
      file: textDocument(thought.text),
    });
  // The rules of this folder for the dragging: what happens on a drop, when it is held on, and over the
  // bin.
  useTreeSource(
    null,
    {
      around: null,
      onDrop: ({ page }, landing) => {
        const game = landing.does === 'giveGame' && games.find(({ id }) => id === landing.gameId);
        const thought = find(page);
        if (!game || !thought) return false;
        const move = () => giveGame(thought.id, game, landing.folder);
        move().catch(() => offer("That didn't save", move, 'Try again'));
        return true;
      },
      onStay: ({ page }) => {
        const thought = find(page);
        if (thought) openMenu(thought);
      },
      toBin: ({ page }) => {
        const thought = find(page);
        return thought ? { label: 'Delete', onDrop: () => void remove(thought) } : null;
      },
    },
    thoughts.map(({ id }) => id).join(),
  );
  const line = { gameId: null, folder: noGame, page: null };
  return (
    <>
      <Row
        line={{ ...line, key: noGame }}
        depth={0}
        label="No game yet"
        count={thoughts.length}
        fold={isOpen}
        onPress={() => onFold(noGame)}
      />
      {isOpen && (
        <>
          {thoughts.map((thought) => {
            const page: TreePage = {
              kind: 'thought',
              id: thought.id,
              title: titleOf(thought.text),
              depth: 0,
              isDone: false,
              rank: 0,
            };
            return (
              <Row
                key={thought.id}
                line={{ ...line, key: inFolder(noGame, page), page }}
                depth={1}
                label={page.title}
                isNow={samePage(opened?.page ?? null, page)}
                canMove
                onMenu={() => openMenu(thought)}
                onPress={() => onOpen({ gameId: null, page: { kind: 'thought', id: thought.id } })}
              />
            );
          })}
          <Row
            line={{ ...line, key: `${noGame}/add`, isLast: true }}
            depth={1}
            label="+ Note"
            about="No game yet"
            isAction
            onPress={() => onNew(null, 'notes')}
          />
        </>
      )}
      {held.menu}
      {moving && <MoveMenu note={moving} onClose={() => setMovingId(null)} onMoved={onFiled} />}
    </>
  );
}
