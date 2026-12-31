/** One box on such a page, with its title bar and its buttons. */

import { useCallback, useRef, type PropsWithChildren } from 'react';
import type { ViewInstance } from 'react-native';

import type { BoxMove } from '@/domain/basics/boxes';
import { useSetClosed } from '@/state/closed-boxes';
import { play } from '@/state/sounds';
import { ArrangeSlot, type Arranger } from '@/components/touch/arrange';
import type { MenuItem } from '@/components/ui/menu';
import { TourSpot, useTourHold } from '@/components/tour/tour-spot';
import { useUndo } from '@/components/ui/undo';

import { BoxContext, type Slide } from './box-context';
import { ContentContext, usePageEnd } from './page-end';

type Props = PropsWithChildren<{
  /** The name it is saved under when closed, such as "game.photos". */
  id: string;
  /** Its own name on the page, such as "photos". */
  part: string;
  closed: readonly string[];
  arranger: Arranger;
  /** The moves that change something. VoiceOver has them, because it can't drag. */
  moves: { label: string; to: BoxMove }[];
  onMove: (to: BoxMove) => Promise<unknown>;
  /** To the other column of a wide page, for VoiceOver as well. */
  across?: { label: string; onMove: () => Promise<unknown> } | false;
  /** It is in the More box, and only opened from there. */
  isHidden: boolean;
  /** Puts it in More or back on the page. Left out where the box always shows. */
  onHide?: (hidden: boolean) => Promise<unknown>;
  /** Shut until the player opens it once. `closedBoxes` then has its name with `.open`. */
  startsShut?: boolean;
  /** Set where the panel opens and closes in a way of its own. */
  folded?: 'open' | 'shut';
  /** It can't be moved, because its place means something. */
  stays?: boolean;
  isFull: boolean;
  /** Left out where the box can't fill the page. */
  onFull?: (full: boolean) => void;
}>;

/** Gives the panel inside it a place on the page: it can be moved, closed, hidden and made full size. */
export function Box({
  id,
  part,
  closed,
  arranger,
  moves,
  onMove,
  across,
  isHidden,
  onHide,
  startsShut,
  folded,
  stays,
  isFull,
  onFull,
  children,
}: Props) {
  const saveClosed = useSetClosed();
  const offer = useUndo();
  const tourHold = useTourHold();
  // Only what differs from the usual is saved. So a box that starts shut is remembered when it is open.
  const name = startsShut ? `${id}.open` : id;
  const isClosed = !folded && !isFull && closed.includes(name) !== Boolean(startsShut);
  const isArranging = arranger.isOn;
  const place = useRef<ViewInstance>(null);
  const { isEnd, tell } = usePageEnd(place, isFull || isClosed || isArranging || folded === 'shut');
  const { slid, setSlide } = arranger;
  const slideThis = useCallback((next: Slide) => setSlide(part, next), [setSlide, part]);

  // Every change goes this way, so one that fails always offers another try.
  const attempt = (save: () => Promise<unknown>, then?: () => void) => {
    save().then(then, () => offer("That didn't save", save, 'Try again'));
  };
  const setClosed = (next: boolean) => {
    play(next ? 'shut' : 'open');
    attempt(() => saveClosed(name, next !== Boolean(startsShut)));
  };
  const hide = (title: string) => {
    if (!onHide) return;
    // Out of full size first, or a page of nothing else stays behind.
    if (isFull) onFull?.(false);
    attempt(
      () => onHide(!isHidden),
      () =>
        offer(isHidden ? `${title} stays on the page now` : `${title} is in More`, () => onHide(isHidden)),
    );
  };

  return (
    <BoxContext
      value={{
        isClosed,
        onOpen: () => setClosed(false),
        onClose: () => setClosed(true),
        isFull,
        fills: isEnd,
        onFull,
        isHidden,
        onHide: onHide && hide,
        hasMore: true,
        moves: [
          ...moves.map(({ label, to }): MenuItem => ({ label, onPress: () => attempt(() => onMove(to)) })),
          ...(across ? [{ label: across.label, onPress: () => attempt(across.onMove) }] : []),
        ],
        isArranging,
        isHeld: arranger.heldId === part,
        slide: slid?.id === part ? slid.slide : null,
        setSlide: slideThis,
        arrange: stays
          ? undefined
          : () => {
              if (isFull) onFull?.(false);
              arranger.start(part, false);
            },
        lift:
          isFull || stays
            ? undefined
            : (onStay) => {
                arranger.lift(part, onStay);
                tourHold();
              },
      }}>
      <ContentContext value={tell}>
        {isFull ? (
          // Its place on the page behind it is the one that can be moved.
          children
        ) : (
          <ArrangeSlot id={part} arranger={arranger} dim={isHidden} fills={isEnd} viewRef={place}>
            {id === 'game.stops' ? (
              <TourSpot step="hold" fills>
                {children}
              </TourSpot>
            ) : (
              children
            )}
          </ArrangeSlot>
        )}
      </ContentContext>
    </BoxContext>
  );
}
