/** Picks a game and a category for something written on the Notes page. */

import { useState } from 'react';

import type { Game } from '@/domain/games/game';
import { filterGames, findGames, isLargeLibrary, nowPlaying, sortGames } from '@/domain/games/library';
import { useNowPicked } from '@/state/preferences';
import { useGames, useOpenSessions, useOwnTabs, useRunningGame } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { Chip, Chips, SideChips } from '@/components/ui/chip';
import { findGameLabel, GameList, noGameFound } from '@/components/library/game-list';
import { IconButton } from '@/components/ui/icon-button';
import { Menu } from '@/components/ui/menu';
import { usePickedFirst } from '@/components/ui/picked-first';
import { WritingRow } from '@/components/writing/writing-row';

import { CategoryChips, categoriesFor, categoryIds } from './category-chips';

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

/** So many games being played are in the row. The list has the rest, or the row would never end. */
const mostInRow = 6;

const byLastPlayed = (games: Game[]) => sortGames(filterGames(games, 'all'), 'lastPlayed');

/** The same choices in one row, for a text box that covers the page. */
export function FilingPicks({
  filing,
  onChange,
  save,
}: Props & { save: { disabled: boolean; why?: string | false | null; onPress: () => void } }) {
  const { games, playing, own, picked, noteKind, pick } = useFiling({
    filing,
    onChange,
  });
  // Games that are played now come first. `Set` drops the second mention of a game that is in both lists.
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
          ...(isLargeLibrary(inOrder) && {
            find: {
              label: findGameLabel,
              nothing: noGameFound,
              search: (typed: string) =>
                findGames(inOrder, typed).map(({ id, title }) => ({ id, label: title })),
            },
          }),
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
  const [picking, setPicking] = useState<'list' | 'search' | null>(null);
  const { gameId, category } = filing;
  // The one it started with stays in the row, whatever is picked after it.
  const [startId] = useState(gameId);
  const pickedFirst = usePickedFirst([gameId ?? noGame]);
  const start = games.find(({ id }) => id === startId);
  // A few games are chips that can be tapped at once. The others are behind a button that opens a list.
  const inRow = playing.slice(0, mostInRow);
  const away = [picked, start].flatMap((game) => (game && !inRow.includes(game) ? [game] : []));
  const near = [...new Set([...away, ...inRow])];
  const all = [...new Set([...playing, ...byLastPlayed(games)])];
  const others = all.filter((game) => !near.includes(game));
  const canSearch = near.length > 0 && others.length > 0 && isLargeLibrary(all);
  if (games.length === 0 && mustPick) {
    return <AppText variant="small">Add a game first.</AppText>;
  }
  return (
    <>
      <SideChips
        accessibilityRole="radiogroup"
        end={
          canSearch ? (
            <IconButton icon="search" label={findGameLabel} onPress={() => setPicking('search')} />
          ) : undefined
        }>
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
        {others.length > 0 && !canSearch && (
          <Chip
            role="radio"
            label={near.length > 0 ? 'Other game' : 'Pick a game'}
            selected={false}
            onPress={() => setPicking('list')}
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
      {picking && (
        <Menu title="Which game?" finds={isLargeLibrary(all)} onClose={() => setPicking(null)}>
          <GameList
            games={all}
            atFirst={others}
            shownAtFirst={20}
            autoFocus={picking === 'search'}
            onPick={(id) => {
              setPicking(null);
              pick(id);
            }}
          />
        </Menu>
      )}
    </>
  );
}
