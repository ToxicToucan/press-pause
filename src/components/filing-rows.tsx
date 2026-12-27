import { useState } from 'react';
import { View } from 'react-native';

import type { Game } from '@/domain/game';
import { filterGames, nowPlaying, sortGames } from '@/domain/library';
import {
  useGames,
  useNowPicked,
  useOpenSessions,
  useOwnTabs,
  useRunningGame,
} from '@/state/journal-provider';

import { AppText } from './app-text';
import { CategoryChips, categoriesFor, categoryIds } from './category-chips';
import { Chip, Chips, SideChips } from './chip';
import { LinkRow } from './link-row';
import { Menu } from './menu';
import { usePickedFirst } from './picked-first';
import { WritingRow } from './writing-row';

/** Where something written goes: a game, and there a kind of entry or one of the player's own tabs. */
export type Filing = { gameId: string | null; category: string };

/** What was picked before, without a game that was deleted since. A to-do stays one for the next game. */
export const toFiling = ({ gameId, category }: Filing, games: Game[]): Filing =>
  games.some(({ id }) => id === gameId)
    ? { gameId, category }
    : { gameId: null, category: category === 'todo' ? category : 'note' };

const usual = ['note', 'todo', ...categoryIds] as const;

type Props = {
  filing: Filing;
  onChange: (part: Partial<Filing>) => void;
  /** Without a game there is nothing to do, so that isn't a choice. */
  mustPick?: boolean;
};

const noGame = 'none';

/** What there is to pick, and what a pick changes. */
function useFiling({ filing, onChange }: Pick<Props, 'filing' | 'onChange'>) {
  const games = useGames() ?? [];
  const running = useRunningGame();
  const playing = nowPlaying(games, running?.gameId, useOpenSessions() ?? [], useNowPicked() ?? null);
  const own = useOwnTabs(filing.gameId ?? '') ?? [];
  const { gameId, category } = filing;
  const known = usual.some((one) => one === category) || own.some(({ id }) => id === category);
  return {
    games,
    playing,
    own,
    picked: games.find(({ id }) => id === gameId),
    /** The kind of a note. */
    noteKind: known && category !== 'note' && category !== 'todo' ? category : 'misc',
    // Another game doesn't have the same tabs.
    pick: (id: string | null) =>
      id !== gameId &&
      onChange({
        gameId: id,
        category: usual.some((one) => one === category) ? category : 'note',
      }),
  };
}

const byLastPlayed = (games: Game[]) => sortGames(filterGames(games, 'all'), 'lastPlayed');

/** The same choices in one row, for a text box that covers the page. */
export function FilingPicks({
  filing,
  onChange,
  save,
}: Props & { save: { disabled: boolean; onPress: () => void } }) {
  const { games, playing, own, picked, noteKind, pick } = useFiling({
    filing,
    onChange,
  });
  const inOrder = [...new Set([...playing, ...byLastPlayed(games)])];
  return (
    <WritingRow
      picks={[
        {
          label: 'Game',
          value: picked?.id ?? noGame,
          options: [
            { id: noGame, label: 'No game yet' },
            ...inOrder.map(({ id, title }) => ({ id, label: title })),
          ],
          onPick: (id) => pick(id === noGame ? null : id),
        },
        ...(picked
          ? [
              {
                label: 'Kind',
                value: filing.category === 'todo' ? 'todo' : noteKind,
                options: [{ id: 'todo', label: 'To-do' }, ...categoriesFor(own)],
                onPick: (category: string) => onChange({ category }),
              },
            ]
          : []),
      ]}
      save={save}
    />
  );
}

/** One row for the game, and under it one for what it is. Both scroll sideways. */
export function FilingRows({ filing, onChange, mustPick }: Props) {
  const { games, playing, own, picked, noteKind, pick } = useFiling({
    filing,
    onChange,
  });
  const [isPicking, setIsPicking] = useState(false);
  const { gameId, category } = filing;
  // The one it started with stays in the row, whatever is picked after it.
  const [startId] = useState(gameId);
  const pickedFirst = usePickedFirst([gameId ?? noGame]);
  const start = games.find(({ id }) => id === startId);
  const away = [picked, start].flatMap((game) => (game && !playing.includes(game) ? [game] : []));
  const near = [...new Set([...away, ...playing])];
  const others = byLastPlayed(games).filter((game) => !near.includes(game));
  if (games.length === 0 && mustPick) {
    return <AppText variant="small">Add a game first.</AppText>;
  }
  return (
    <>
      <SideChips accessibilityRole="radiogroup">
        {pickedFirst<{ id: string; title: string }>([
          ...(mustPick ? [] : [{ id: noGame, title: 'No game yet' }]),
          ...near,
        ]).map(({ id, title }) => (
          <Chip
            key={id}
            role="radio"
            label={title}
            selected={id === (picked?.id ?? noGame)}
            onPress={() => pick(id === noGame ? null : id)}
          />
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
        <>
          <Chips accessibilityRole="radiogroup">
            <Chip
              role="radio"
              icon="notes"
              label="Note"
              selected={category !== 'todo'}
              onPress={() => onChange({ category: 'misc' })}
            />
            <Chip
              role="radio"
              icon="todo"
              label="To-do"
              selected={category === 'todo'}
              onPress={() => onChange({ category: 'todo' })}
            />
          </Chips>
          {category !== 'todo' && (
            <CategoryChips value={noteKind} own={own} onChange={(id) => onChange({ category: id })} />
          )}
        </>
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
