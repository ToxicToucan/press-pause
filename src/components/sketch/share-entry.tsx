/** The share menu of a note or a to-do. Its drawings are only read once it opens. */

import type { Entry } from '@/domain/journal/entry';
import { toSvg } from '@/domain/sketch/svg';
import { entryDocument } from '@/domain/writing/document';
import { useGame, useNoteSketches, useOwnTabs } from '@/state/records';
import { printColors } from '@/theme/sketch-ink';

import { ShareAs, withoutHidden } from '@/components/sharing/share-as';

type Props = { entry: Entry; all: Entry[]; onClose: () => void };

/** Shares a note together with its drawings. */
export function ShareEntry({ entry, all, onClose }: Props) {
  const game = useGame(entry.gameId);
  const tabs = useOwnTabs(entry.gameId);
  const sketches = useNoteSketches(entry.id);
  if (!game || !tabs || !sketches) return null;
  const drawings = sketches.map(({ sketch }) => toSvg(sketch, printColors));
  return (
    <ShareAs
      document={entryDocument(entry, { all, tabs, gameTitle: game.title, drawings })}
      note={entry.hidden.length > 0 ? withoutHidden : undefined}
      onClose={onClose}
    />
  );
}
