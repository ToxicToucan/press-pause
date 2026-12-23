import { router } from 'expo-router';

import type { Game } from '@/domain/game';
import { usePlayTime } from '@/state/journal-provider';

import { Button } from './button';
import { useEndSession } from './end-session';

export const startSession = (id: string) => router.push({ pathname: '/game/[id]/start', params: { id } });

/** Starts a session, or ends the one that is open. Pausing the timer changes nothing here. */
export function SessionButton({ game: { id, title }, small }: { game: Game; small?: boolean }) {
  const time = usePlayTime(id);
  const endSession = useEndSession();
  const isOpen = Boolean(time?.sitting);
  return (
    <Button
      label={isOpen ? 'End session' : 'Start session'}
      accessibilityLabel={isOpen ? `End the session of ${title}` : `Start a session of ${title}`}
      kind="outline"
      small={small}
      onPress={() => (isOpen ? void endSession(id) : startSession(id))}
    />
  );
}
