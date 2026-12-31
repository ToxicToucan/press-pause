/** Which game? on a page that is not about one. */

import type { Game } from '@/domain/games/game';
import { filterGames, sortGames } from '@/domain/games/library';
import { useTimed } from '@/state/preferences';
import { useGames, useOpenSessions, useRunningGame } from '@/state/records';

import { Button } from '@/components/ui/button';
import { GameList } from '@/components/library/game-list';
import { Panel } from '@/components/page/panel';

/** The answer to "Which game?" when the player doesn't want to say. */
export const noGameYet = 'inbox';

/** Every game, with the ones being played first, and the one whose session is on. Undefined while loading. */
export function useGameChoices(): { games: Game[]; inSession: string | undefined } | undefined {
  const games = useGames();
  const running = useRunningGame();
  const open = useOpenSessions();
  const timed = useTimed();
  if (!games || running === undefined || !open || timed === undefined) return undefined;
  const rank = ({ id, playState }: Game) =>
    id === running?.gameId ? 3 : open.includes(id) ? 2 : Number(playState === 'playing');
  return {
    games: sortGames(filterGames(games, 'all'), 'lastPlayed').sort((a, b) => rank(b) - rank(a)),
    inSession: running?.gameId ?? (timed === false ? open[0] : undefined),
  };
}

/**
 * The game something new is most likely about: the one whose timer is on, or else the only one with an
 * open session, such as a paused one. Null when that isn't clear, and undefined while loading.
 */
export function useSessionGame(): string | null | undefined {
  const running = useRunningGame();
  const open = useOpenSessions();
  if (running === undefined || !open) return undefined;
  return running?.gameId ?? (open.length === 1 ? open[0] : null);
}

const shownAtFirst = 6;

type Props = {
  games: Game[];
  /** Offers "No game yet", which picks `noGameYet`. */
  canSkip: boolean;
  onPick: (id: string) => void;
  onAdd?: () => void;
};

/** Asks which game something belongs to, when it came from outside the app. */
export function WhichGame({ games, canSkip, onPick, onAdd }: Props) {
  return (
    <Panel main list={games.length} label="Which game?">
      {games.length > 0 && <GameList games={games} shownAtFirst={shownAtFirst} onPick={onPick} />}
      {onAdd && <Button label="Add a game" kind="quiet" onPress={onAdd} />}
      {canSkip && <Button label="No game yet" kind="quiet" onPress={() => onPick(noGameYet)} />}
    </Panel>
  );
}
