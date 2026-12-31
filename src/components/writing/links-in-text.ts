/** What happens when a link in the player's text is tapped. */

import { openURL } from 'expo-linking';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo } from 'react';

import { findTarget, targetsOf, type Target } from '@/domain/writing/notepad';
import { useEntries, usePeople, usePlaces } from '@/state/records';
import { openPerson, openPlace, openRead } from '@/components/journal/game-routes';

import type { MarkdownTaps } from './markdown';

/** A page over the app. Only mail needs another app. */
export const openUrl = (url: string) =>
  void (/^https?:/i.test(url) ? openBrowserAsync(url) : openURL(url)).catch(() => undefined);

/** Everything in a game that a [[link]] can go to. Empty while it loads, and without a game. */
function useTargets(gameId: string): Target[] | null {
  const entries = useEntries(gameId);
  const people = usePeople(gameId);
  const places = usePlaces(gameId);
  return useMemo(
    () => (entries && people && places ? targetsOf({ entries, people, places }) : null),
    [entries, people, places],
  );
}

/** What the links in a text do on a page to read: each opens the page about that thing. */
export function useLinks(gameId: string): MarkdownTaps {
  const targets = useTargets(gameId);
  return {
    onUrl: openUrl,
    // While it loads no link looks broken.
    isKnown: targets ? (name) => findTarget(targets, name) !== null : undefined,
    onLink: (name) => {
      const target = targets && findTarget(targets, name);
      if (!target) return;
      const { kind, id } = target;
      if (kind === 'person') openPerson(gameId, id);
      else if (kind === 'place') openPlace(gameId, id);
      else openRead({ id: gameId, entry: id });
    },
  };
}
