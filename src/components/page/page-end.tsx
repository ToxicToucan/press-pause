/** Gives the room left at the end of a page to the one box that has a use for it. */

import {
  createContext,
  use,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import type { ViewInstance } from 'react-native';

/** What makes good use of more room: a large text box, or a long list. */
type Content = 'text' | 'list';
type Place = { id: string; view: ViewInstance; content: Content };
type Places = { put: (place: Place) => void; drop: (id: string) => void };

/** The windows that could reach the end of the page, and the one that does. */
const PlacesContext = createContext<Places | null>(null);
const EndContext = createContext<string | null>(null);

type Tell = (id: string, content: Content | null) => void;
/** Tells the window around it what is in it. */
export const ContentContext = createContext<Tell | null>(null);

/** `Node.DOCUMENT_POSITION_FOLLOWING`, which React Native has no name for. */
const following = 4;
const comesAfter = (first: ViewInstance, second: ViewInstance) =>
  // Tests have no places to compare, and there the later one is the one that was added later.
  first.compareDocumentPosition ? (first.compareDocumentPosition(second) & following) !== 0 : true;

/**
 * Which box is the last on the page and so gets the rest of the room. A text box wins over a list, because
 * empty room is of more use for writing.
 */
function endOf(places: Iterable<Place>): string | null {
  let end: Place | null = null;
  for (const place of places) {
    const isSame = end?.content === place.content;
    if (!end || (isSame ? comesAfter(end.view, place.view) : place.content === 'text')) end = place;
  }
  return end?.id ?? null;
}

/**
 * Picks one window that takes the room left on the page: the last one with a large text box, or else the
 * last one with a long list. Settings and short forms would be mostly empty, so they keep their own size. The
 * views between a window and the page have to be able to grow.
 *
 * `Screen` has one. `own` starts another for a column of its own, and `off` leaves out what is inside,
 * such as a tab that isn't showing.
 */
export function PageEnd({ own, off, children }: { own?: boolean; off?: boolean; children: ReactNode }) {
  const outer = use(PlacesContext);
  const outerEnd = use(EndContext);
  const places = useRef(new Map<string, Place>());
  const [end, setEnd] = useState<string | null>(null);
  const settle = useCallback(() => setEnd(endOf(places.current.values())), []);
  const mine = useMemo<Places>(
    () => ({
      put: (place) => {
        places.current.set(place.id, place);
        settle();
      },
      drop: (id) => {
        places.current.delete(id);
        settle();
      },
    }),
    [settle],
  );
  // Boxes can trade places without coming or going.
  useLayoutEffect(settle);
  return (
    <PlacesContext value={off ? null : own ? mine : outer}>
      <EndContext value={off ? null : own ? end : outerEnd}>{children}</EndContext>
    </PlacesContext>
  );
}

/** For what makes good use of more room, and null for the rest. `tell` belongs to the window it is in. */
export function useContent(content: Content | null, tell: Tell | null) {
  const id = useId();
  useLayoutEffect(() => {
    if (!content) return;
    tell?.(id, content);
    return () => tell?.(id, null);
  }, [id, tell, content]);
}

/**
 * Whether this window is the one that takes the room left on the page. Shut windows, and those that stand
 * somewhere else, are `isOut`. Put `tell` in a `ContentContext` around what is in it.
 */
export function usePageEnd(view: RefObject<ViewInstance | null>, isOut: boolean) {
  const id = useId();
  const places = use(PlacesContext);
  const end = use(EndContext);
  const inside = useRef(new Map<string, Content>());
  const [content, setContent] = useState<Content | null>(null);
  const tell = useCallback<Tell>((from, what) => {
    if (what) inside.current.set(from, what);
    else inside.current.delete(from);
    const all = [...inside.current.values()];
    setContent(all.includes('text') ? 'text' : (all[0] ?? null));
  }, []);
  useLayoutEffect(() => {
    if (isOut || !content || !places || !view.current) return;
    places.put({ id, view: view.current, content });
    return () => places.drop(id);
  }, [id, places, view, isOut, content]);
  return { isEnd: !isOut && end === id, tell };
}
