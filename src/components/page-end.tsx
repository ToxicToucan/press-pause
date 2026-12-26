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

type Place = { id: string; view: ViewInstance; claims: boolean };
type Places = { put: (place: Place) => void; drop: (id: string) => void };

/** The windows that could reach the end of the page, and the one that does. */
const PlacesContext = createContext<Places | null>(null);
const EndContext = createContext<string | null>(null);

/** `Node.DOCUMENT_POSITION_FOLLOWING`, which React Native has no name for. */
const following = 4;
const comesAfter = (first: ViewInstance, second: ViewInstance) =>
  // Tests have no places to compare, and there the later one is the one that was added later.
  first.compareDocumentPosition ? (first.compareDocumentPosition(second) & following) !== 0 : true;

function endOf(places: Iterable<Place>): string | null {
  let end: Place | null = null;
  for (const place of places) {
    if (end?.claims && !place.claims) continue;
    if (!end || (place.claims && !end.claims) || comesAfter(end.view, place.view)) end = place;
  }
  return end?.id ?? null;
}

/**
 * Picks one window that takes the room left on the page, so no page ends in blank space: the last open
 * one, or the one that asks for it. Every window inside takes part by itself, as long as the views
 * between it and the page can grow.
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

type Options = {
  /** Shut windows, and those that stand somewhere else, never reach the end. */
  isOut: boolean;
  /** Goes before the last one, such as a page to write on with a list under it. */
  claims?: boolean;
};

/** Whether this window is the one that takes the room left on the page. */
export function usePageEnd(view: RefObject<ViewInstance | null>, { isOut, claims = false }: Options) {
  const id = useId();
  const places = use(PlacesContext);
  const end = use(EndContext);
  useLayoutEffect(() => {
    if (isOut || !places || !view.current) return;
    places.put({ id, view: view.current, claims });
    return () => places.drop(id);
  }, [id, places, view, isOut, claims]);
  return !isOut && end === id;
}
