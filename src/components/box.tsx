import { useCallback, type PropsWithChildren } from 'react';

import type { BoxMove } from '@/domain/boxes';
import { useJournal } from '@/state/journal-provider';

import { Slot, type Arranger } from './arrange';
import { BoxContext, type Slide } from './box-context';
import { TourSpot, useTourHold } from './tour-spot';
import { useUndo } from './undo';

type Props = PropsWithChildren<{
  /** The name it is saved under when closed, such as "game.photos". */
  id: string;
  /** Its own name on the page, such as "photos". */
  part: string;
  closed: string[];
  arranger: Arranger;
  /** The moves that change something. VoiceOver has them, because it can't drag. */
  moves: { label: string; to: BoxMove }[];
  onMove: (to: BoxMove) => Promise<unknown>;
  isHidden: boolean;
  /** Left out where the box always shows. */
  onHide?: (hidden: boolean) => Promise<unknown>;
  /** Shut until the player opens it once. `closedBoxes` then has its name with `.open`. */
  startsShut?: boolean;
  /** The panel opens and closes in a way of its own. */
  folds?: boolean;
  /** Open, it takes what room is left on the page. */
  fills?: boolean;
  isFull: boolean;
  onFull: (full: boolean) => void;
}>;

/** Gives the panel inside it a place on the page: it can be moved, closed, hidden and made full size. */
export function Box({
  id,
  part,
  closed,
  arranger,
  moves,
  onMove,
  isHidden,
  onHide,
  startsShut,
  folds,
  fills,
  isFull,
  onFull,
  children,
}: Props) {
  const { settings } = useJournal();
  const offer = useUndo();
  const tourHold = useTourHold();
  const name = startsShut ? `${id}.open` : id;
  const isClosed = !folds && !isFull && closed.includes(name) !== Boolean(startsShut);
  const isArranging = arranger.isOn;
  const { slid, setSlide } = arranger;
  const slideThis = useCallback((next: Slide) => setSlide(part, next), [setSlide, part]);

  const attempt = (save: () => Promise<unknown>, then?: () => void) => {
    save().then(then, () => offer("That didn't save", save, 'Try again'));
  };
  const setClosed = (next: boolean) =>
    attempt(() =>
      settings.set(
        'closedBoxes',
        [...closed.filter((other) => other !== name), ...(next !== Boolean(startsShut) ? [name] : [])].join(),
      ),
    );
  const hide = (title: string) => {
    if (!onHide) return;
    // Out of full size first, or a page of nothing else stays behind.
    if (isFull) onFull(false);
    attempt(
      () => onHide(!isHidden),
      // While arranging it stays in sight, with a plus.
      isHidden || isArranging
        ? undefined
        : () =>
            offer(`${title} hidden, not deleted. The end of the page can bring it back`, () => onHide(false)),
    );
  };

  return (
    <BoxContext
      value={{
        isClosed,
        onOpen: () => setClosed(false),
        onClose: () => setClosed(true),
        isFull,
        onFull,
        isHidden,
        onHide: onHide && hide,
        moves: moves.map(({ label, to }) => ({ label, onPress: () => attempt(() => onMove(to)) })),
        isArranging,
        isHeld: arranger.heldId === part,
        slide: slid?.id === part ? slid.slide : null,
        setSlide: slideThis,
        arrange: () => {
          if (isFull) onFull(false);
          arranger.start(part, false);
        },
        lift: isFull
          ? undefined
          : (onStay) => {
              arranger.lift(part, onStay);
              tourHold();
            },
      }}>
      {isFull ? (
        // Its place on the page behind it is the one that can be moved.
        children
      ) : (
        <Slot id={part} arranger={arranger} dim={isHidden} fills={fills && !isClosed && !isArranging}>
          {id === 'game.stops' ? <TourSpot step="hold">{children}</TourSpot> : children}
        </Slot>
      )}
    </BoxContext>
  );
}
