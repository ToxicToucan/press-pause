/** Keeps where the player is in a guide while it is open. */

import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';

import { isToPage, type Link } from '@/domain/journal/link';
import type { ReadingPlace } from '@/domain/journal/reading-place';
import { useJournal } from '@/state/journal-context';
import type { Journal } from '@/storage/journal';

/** A website and a video say where they are again and again, and this is often enough for the journal. */
const saveEveryMs = 4000;

/** Where the player just was, until the journal has it. The same guide can open again before that. */
const justNow = new Map<string, ReadingPlace>();
const nameOf = ({ id, url }: Pick<Link, 'id' | 'url'>) => `${id}/${url}`;
/** The place to open a guide at. */
export function newestPlace(link: Link): ReadingPlace | null {
  if (isToPage(link)) return link.place ?? { in: 'pdf', page: link.start!, of: link.start! };
  return justNow.get(nameOf(link)) ?? link.place;
}

/**
 * Keeps the place in one guide. It hears about every bit of scrolling, so it only saves now and then, and
 * once more at the end. A quiet save doesn't make the other pages read anything again.
 */
function keeperFor(links: Journal['links'], linkId: string, url: string) {
  const name = nameOf({ id: linkId, url });
  let last: ReadingPlace | null = null;
  let savedAt = 0;
  let isSaved = true;
  const save = (isQuiet: boolean) => {
    if (!last) return;
    const place = last;
    savedAt = Date.now();
    isSaved = true;
    // When it fails, the next one tries again.
    links.keepPlace(linkId, place, isQuiet, url).then(
      () => !isQuiet && justNow.get(name) === place && justNow.delete(name),
      () => undefined,
    );
  };
  return {
    come: (place: ReadingPlace) => {
      last = place;
      justNow.set(name, place);
      isSaved = false;
      if (Date.now() - savedAt > saveEveryMs) save(true);
    },
    pause: () => !isSaved && save(true),
    end: () => save(false),
  };
}

/** A link to one page of a PDF leads there however far the player reads on. */
const stay = () => undefined;

/**
 * Gives a function for every place the player comes by. It is saved quietly now and then, so a closed app
 * loses little, and out loud when the guide closes, so that the rest of the app shows it.
 */
export function usePlaceKeeper(link: Link): (place: ReadingPlace) => void {
  const { links } = useJournal();
  const { id, url } = link;
  const isFixed = isToPage(link);
  const kept = useMemo(() => keeperFor(links, id, url), [links, id, url]);
  useEffect(() => {
    const leaving = AppState.addEventListener('change', (state) => state !== 'active' && kept.pause());
    return () => {
      leaving.remove();
      kept.end();
    };
  }, [kept]);
  return isFixed ? stay : kept.come;
}
