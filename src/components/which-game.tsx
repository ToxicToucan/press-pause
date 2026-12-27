import { useState } from 'react';
import { View } from 'react-native';

import type { Game } from '@/domain/game';
import { filterGames, sortGames } from '@/domain/library';
import { useGames, useOpenSessions, useRunningGame, useTimed } from '@/state/journal-provider';

import { Button } from './button';
import { describeGame } from './game-card';
import { LinkRow } from './link-row';
import { Panel } from './panel';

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

export function WhichGame({ games, canSkip, onPick, onAdd }: Props) {
  const [all, setAll] = useState(false);
  const shown = all ? games : games.slice(0, shownAtFirst);
  return (
    <Panel main list={shown.length} label="Which game?">
      <View>
        {shown.map((game) => (
          <LinkRow
            key={game.id}
            label={game.title}
            about={describeGame(game)}
            onPress={() => onPick(game.id)}
          />
        ))}
      </View>
      {shown.length < games.length && (
        <Button label={`Show all ${games.length}`} kind="quiet" onPress={() => setAll(true)} />
      )}
      {onAdd && <Button label="Add a game" kind="quiet" onPress={onAdd} />}
      {canSkip && <Button label="No game yet" kind="quiet" onPress={() => onPick(noGameYet)} />}
    </Panel>
  );
}
