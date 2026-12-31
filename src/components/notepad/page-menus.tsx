/** The menus of a page in Notepad mode. */

import { useState } from 'react';

import type { SharedDocument } from '@/domain/writing/document';
import type { HideableKind } from '@/domain/journal/hidden';
import { useJournal } from '@/state/journal-context';

import { chooseHidden } from '@/components/journal/spoilers';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { ShareAs, withoutHidden } from '@/components/sharing/share-as';
import { useUndo } from '@/components/ui/undo';
import { openPerson, openPlace } from '@/components/journal/game-routes';

type Named = { id: string; name: string; hidden: string[] };

/** What can be done with a character or a place, on its page and in the folders. */
export function useNamedActions(gameId: string, kind: 'person' | 'place') {
  const journal = useJournal();
  const offerUndo = useUndo();
  const list = kind === 'person' ? journal.people : journal.places;
  const remove = async ({ id, name }: Named): Promise<void> => {
    try {
      await list.remove(id);
      offerUndo(`Deleted ${name}`, () => list.restore(id));
    } catch {
      offerUndo("That didn't save", () => list.remove(id), 'Try again');
    }
  };
  const itemsFor = (one: Named): MenuItem[] => [
    {
      label: 'Details',
      onPress: () => (kind === 'person' ? openPerson : openPlace)(gameId, one.id),
    },
    {
      label: one.hidden.length > 0 ? 'Change what’s hidden' : 'Hide spoilers',
      onPress: () => chooseHidden(gameId, kind satisfies HideableKind, one.id),
    },
    { label: 'Delete', onPress: () => void remove(one) },
  ];
  return { remove, itemsFor };
}

type HeldPage = {
  title: string;
  items: MenuItem[];
  /** What Share makes a file of. Null has a hidden name, which Share then says. */
  file?: SharedDocument | null;
  /** Something in it is hidden, which the file leaves out. */
  leavesOut?: boolean;
};

/** The menu of a page that is held in the folders, with Share as on the page itself. */
export function useHeldMenu() {
  const [held, setHeld] = useState<HeldPage | null>(null);
  const [shared, setShared] = useState<HeldPage | null>(null);
  // A page with nothing on it has nothing to share.
  const canShare = held && (held.file === null || (held.file && held.file.sections.length > 0));
  return {
    open: setHeld,
    menu: (
      <>
        {held && (
          <Menu
            title={held.title}
            items={
              canShare ? [{ label: 'Share', onPress: () => setShared(held) }, ...held.items] : held.items
            }
            onClose={() => setHeld(null)}
          />
        )}
        {shared && (
          <ShareAs
            document={shared.file ?? null}
            note={shared.leavesOut ? withoutHidden : undefined}
            onClose={() => setShared(null)}
          />
        )}
      </>
    ),
  };
}
