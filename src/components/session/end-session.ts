/** I'm done. */

import { router } from 'expo-router';

import { isForgotten, runningPlay } from '@/domain/sessions/play-time';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';

/**
 * Stops the game's timer, then offers a note about where the player is. A timer
 * left on for hours asks how long they really played first.
 */
export function useEndSession() {
  const { playTime } = useJournal();
  return async (id: string) => {
    let wasRunning = false;
    try {
      const running = runningPlay(await playTime.find(id));
      if (running && isForgotten(running, Date.now())) {
        router.push({ pathname: '/game/[id]/time', params: { id, ending: 'yes' } });
        return;
      }
      if (running) await playTime.pause(id);
      wasRunning = running !== null;
    } catch {
      // Saving the page that opens next stops the timer too.
    }
    buzz('done');
    router.push({
      pathname: '/game/[id]/stop',
      params: { id, ended: wasRunning ? 'running' : 'paused' },
    });
  };
}
