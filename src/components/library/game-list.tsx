/** A list to pick one game from, with a box to find it. */

import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { findGames, isLargeLibrary } from '@/domain/games/library';
import { useToday } from '@/state/today';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { LinkRow } from '@/components/ui/link-row';
import { useShowMore } from '@/components/ui/use-show-more';

import { describeGame } from './game-card';

export const findGameLabel = 'Find a game';
export const noGameFound = 'No game has that in its name.';

type Props = {
  games: Game[];
  /** What shows before anything is typed, when that isn't all of them. */
  atFirst?: Game[];
  shownAtFirst: number;
  /** Starts typing at once, where the player asked to search. */
  autoFocus?: boolean;
  onPick: (id: string) => void;
};

/** Games to pick one from. A large library has a box on top to find it by name. */
export function GameList({ games, atFirst = games, shownAtFirst, autoFocus, onPick }: Props) {
  const [typed, setTyped] = useState('');
  const now = useToday();
  // Typing stays quick while a large library is looked through.
  const words = useDeferredValue(typed);
  const more = useShowMore(shownAtFirst);
  const { shown, moreLabel, showMore } = more(words.trim() ? findGames(games, words) : atFirst);
  return (
    <View style={{ gap: space.sm }}>
      {isLargeLibrary(games) && (
        <Field
          label={findGameLabel}
          finds
          hideLabel
          placeholder={findGameLabel}
          autoFocus={autoFocus}
          returnKeyType="search"
          value={typed}
          onChangeText={setTyped}
        />
      )}
      {shown.length === 0 && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          {noGameFound}
        </AppText>
      )}
      <View>
        {shown.map((game) => (
          <LinkRow
            key={game.id}
            label={game.title}
            about={describeGame(game, now)}
            onPress={() => onPick(game.id)}
          />
        ))}
      </View>
      {moreLabel && <Button label={moreLabel} kind="quiet" onPress={showMore} />}
    </View>
  );
}
