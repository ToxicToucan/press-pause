import { useState, type PropsWithChildren } from 'react';

import type { BoxMove } from '@/domain/boxes';
import { useJournal } from '@/state/journal-provider';

import { AppText } from './app-text';
import { BoxContext } from './box-context';
import { Menu, type MenuItem } from './menu';
import { TourSpot, useTourHold } from './tour-spot';
import { useUndo } from './undo';

/** How a box can be arranged among the others on its page. Leave out what it can't do. */
export type BoxPlace = {
  /** Where the changes count, such as "On every game". */
  about?: string;
  moves?: { label: string; to: BoxMove }[];
  onMove?: (to: BoxMove) => Promise<unknown>;
  isHidden?: boolean;
  onHide?: (hidden: boolean) => Promise<unknown>;
};

type Props = PropsWithChildren<
  BoxPlace & {
    /** The name it is saved under when closed, such as "game.photos". */
    id: string;
    closed: string[];
    /** The panel opens and closes in a way of its own. */
    folds?: boolean;
    isFull?: boolean;
    onFull?: (full: boolean) => void;
  }
>;

/** Gives the panel inside it a menu: what it can do, where it goes, closed or hidden. */
export function Box({
  id,
  closed,
  folds,
  about,
  moves = [],
  onMove,
  isHidden,
  onHide,
  isFull = false,
  onFull,
  children,
}: Props) {
  const { settings } = useJournal();
  const offer = useUndo();
  const tourHold = useTourHold();
  const [menu, setMenu] = useState<{ title: string; items: MenuItem[] } | null>(null);
  const isClosed = !folds && !isFull && closed.includes(id);

  const attempt = (save: () => Promise<unknown>, then?: () => void) => {
    save().then(then, () => offer("That didn't save", save, 'Try again'));
  };
  const setClosed = (next: boolean) =>
    attempt(() =>
      settings.set('closedBoxes', [...closed.filter((other) => other !== id), ...(next ? [id] : [])].join()),
    );
  const itemsFor = (title: string): MenuItem[] => [
    ...(onMove ? moves.map(({ label, to }) => ({ label, onPress: () => attempt(() => onMove(to)) })) : []),
    ...(folds ? [] : [{ label: isClosed ? 'Open' : 'Minimize', onPress: () => setClosed(!isClosed) }]),
    ...(onFull ? [{ label: isFull ? 'Back to its size' : 'Maximize', onPress: () => onFull(!isFull) }] : []),
    ...(onHide
      ? [
          {
            label: isHidden ? 'Stop hiding' : 'Hide',
            onPress: () =>
              attempt(
                () => onHide(!isHidden),
                isHidden
                  ? undefined
                  : () =>
                      offer(`Hid ${title}. The button at the end of the page shows it`, () => onHide(false)),
              ),
          },
        ]
      : []),
  ];

  return (
    <BoxContext
      value={{
        isClosed,
        onOpen: () => setClosed(false),
        onClose: () => setClosed(true),
        isFull,
        onFull,
        openMenu: (title, items) => {
          setMenu({ title, items });
          tourHold();
        },
      }}>
      {id === 'game.stops' ? <TourSpot step="hold">{children}</TourSpot> : children}
      {menu && (
        <Menu
          title={menu.title}
          items={[...menu.items, ...itemsFor(menu.title)]}
          onClose={() => setMenu(null)}>
          {about && moves.length > 0 && <AppText variant="small">{about}</AppText>}
        </Menu>
      )}
    </BoxContext>
  );
}
