/** Does what Siri, Shortcuts or the Action button asked for. */

import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import type { AskedOutside } from '@/domain/app/asked-outside';
import { onAskedOutside } from '@/state/asked-outside';
import { useJournal } from '@/state/journal-context';
import { gameOnStand } from '@/state/records';
import { openGame } from '@/components/library/game-card';
import { useEndSession } from '@/components/session/end-session';
import { useStartSession } from '@/components/session/session-button';
import { openListen } from '@/components/session/session-list';
import { useUndo } from '@/components/ui/undo';

/**
 * All of it is about the game being played, the same one that stands on Home. Each answer shows on a page,
 * so nobody has to wonder whether it worked.
 */
export function SiriOpener() {
  const journal = useJournal();
  const offer = useUndo();
  const start = useStartSession();
  const end = useEndSession();

  const answer = async (what: AskedOutside, at: Date) => {
    // A note without a game asks for one itself.
    if (what === 'note') return router.navigate('/memo');
    const [game, running, open] = await Promise.all([
      gameOnStand(journal),
      journal.playTime.running(),
      journal.playTime.openGames(),
    ]);
    const toHome = (message: string) => offer(message, async () => router.navigate('/'), 'Go to Home');
    if (what === 'pause') {
      if (!running) return toHome('No timer is on');
      await journal.playTime.pause(running.gameId, at);
      return openGame(running.gameId);
    }
    if (what === 'end') {
      const id = running?.gameId ?? (game && open.includes(game.id) ? game.id : open[0]);
      return id ? end(id) : toHome('No session is open');
    }
    if (!game) return toHome('No game is being played. Pick one first');
    if (what === 'recap') return openListen(game.id);
    openGame(game.id);
    await start(game.id);
  };

  // It listens once, and always runs the newest version of what is above.
  const latest = useRef(answer);
  useEffect(() => {
    latest.current = answer;
  });
  useEffect(
    () =>
      onAskedOutside((what, at) => {
        const attempt = (): Promise<void> =>
          latest.current(what, at).catch(() => offer("That didn't work", attempt, 'Try again'));
        void attempt();
      }),
    [offer],
  );
  return null;
}
