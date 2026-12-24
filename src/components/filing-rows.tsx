import { useState } from 'react';
import { View } from 'react-native';

import type { Game } from '@/domain/game';
import { filterGames, nowPlaying, sortGames } from '@/domain/library';
import { memoKinds } from '@/domain/memo';
import {
  useGames,
  useNowPicked,
  useOpenSessions,
  useOwnTabs,
  useRunningGame,
} from '@/state/journal-provider';

import { AppText } from './app-text';
import { Chip, SideChips } from './chip';
import { LinkRow } from './link-row';
import { Menu } from './menu';

/** Where something written goes: a game, and there a kind of entry or one of the player's own tabs. */
export type Filing = { gameId: string | null; category: string };

/** What was picked before, without a game that was deleted since. */
export const toFiling = ({ gameId, category }: Filing, games: Game[]): Filing =>
  games.some(({ id }) => id === gameId) ? { gameId, category } : { gameId: null, category: 'note' };

const usual = ['note', 'todo', 'misc'] as const;

type Props = {
  filing: Filing;
  onChange: (part: Partial<Filing>) => void;
  /** Without a game there is nothing to do, so that isn't a choice. */
  mustPick?: boolean;
};

/** One row for the game, and under it one for what it is. Both scroll sideways. */
export function FilingRows({ filing, onChange, mustPick }: Props) {
  const games = useGames() ?? [];
  const running = useRunningGame();
  const playing = nowPlaying(games, running?.gameId, useOpenSessions() ?? [], useNowPicked() ?? null);
  const own = useOwnTabs(filing.gameId ?? '') ?? [];
  const [isPicking, setIsPicking] = useState(false);
  const { gameId, category } = filing;
  const picked = games.find(({ id }) => id === gameId);
  const near = picked && !playing.includes(picked) ? [picked, ...playing] : playing;
  const others = sortGames(filterGames(games, 'all'), 'lastPlayed').filter((game) => !near.includes(game));
  // Another game doesn't have the same tabs.
  const pick = (id: string | null) =>
    id !== gameId &&
    onChange({ gameId: id, category: usual.some((one) => one === category) ? category : 'note' });
  const known = usual.some((one) => one === category) || own.some(({ id }) => id === category);
  if (games.length === 0 && mustPick) {
    return <AppText variant="small">Add a game first.</AppText>;
  }
  return (
    <>
      <SideChips accessibilityRole="radiogroup">
        {!mustPick && <Chip role="radio" label="No game yet" selected={!picked} onPress={() => pick(null)} />}
        {near.map(({ id, title }) => (
          <Chip key={id} role="radio" label={title} selected={id === gameId} onPress={() => pick(id)} />
        ))}
        {others.length > 0 && (
          <Chip
            role="radio"
            label={near.length > 0 ? 'Other game' : 'Pick a game'}
            selected={false}
            onPress={() => setIsPicking(true)}
          />
        )}
      </SideChips>
      {picked && (
        <SideChips accessibilityRole="radiogroup">
          {usual.map((id) => (
            <Chip
              key={id}
              role="radio"
              label={memoKinds[id]}
              selected={category === id || (id === 'note' && !known)}
              onPress={() => onChange({ category: id })}
            />
          ))}
          {own.map(({ id, name }) => (
            <Chip
              key={id}
              role="radio"
              label={`${name} tab`}
              selected={category === id}
              onPress={() => onChange({ category: id })}
            />
          ))}
        </SideChips>
      )}
      {isPicking && (
        <Menu title="Which game?" onClose={() => setIsPicking(false)}>
          <View>
            {others.map(({ id, title }) => (
              <LinkRow
                key={id}
                label={title}
                onPress={() => {
                  setIsPicking(false);
                  pick(id);
                }}
              />
            ))}
          </View>
        </Menu>
      )}
    </>
  );
}
