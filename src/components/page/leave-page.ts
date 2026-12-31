/**
 * Leaving a page. Every Back, Cancel and Close goes through here, so they all do the same.
 *
 * Usually there is a page underneath, and leaving goes back to it. A page can also be opened directly, by
 * a widget, a link or a refresh in the browser. Then nothing is underneath, and it needs somewhere to go:
 * the page it belongs under.
 */
import { router, type Href } from 'expo-router';

/** Back to where the player came from. `above` is where to go when they came from nowhere. */
export function leavePage(above: Href | (() => void)): void {
  if (router.canGoBack()) router.back();
  else if (typeof above === 'function') above();
  else router.replace(above);
}

/** The same for a page that belongs under a game. */
export const leaveToGame = (id: string) => leavePage({ pathname: '/game/[id]', params: { id } });
