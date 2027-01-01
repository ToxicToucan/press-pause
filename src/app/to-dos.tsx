/** To-dos of all games. */

import { useEffect, useRef, useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { BoxPage } from '@/components/page/box-page';
import { Button } from '@/components/ui/button';
import { useEntryActions, writeEntry } from '@/components/journal/entry-actions';
import { openGame } from '@/components/library/game-card';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { StatusTag } from '@/components/library/status-tag';
import { CoverBeside, TodoList, WaitingGames } from '@/components/journal/todo-list';
import { useShowMore } from '@/components/ui/use-show-more';
import { describeDay } from '@/domain/basics/dates';
import type { Entry } from '@/domain/journal/entry';
import { playStates, type Game } from '@/domain/games/game';
import { nowPlaying } from '@/domain/games/library';
import { firstTodos, groupTodos } from '@/domain/games/todos';
import { isMotionReduced } from '@/state/haptics';
import { useNowPicked } from '@/state/preferences';
import { useGames, useOpenSessions, useRunningGame, useTodos } from '@/state/records';
import { useToday } from '@/state/today';

/** More boxes than this would make it one long list after all. */
const gamesAtFirst = 6;
/** Long enough to see what was ticked. */
const staysMs = 600;

const describeWaiting = ({ playState, lastPlayedAt }: Game, now: Date) =>
  `${playStates[playState]}${lastPlayedAt ? `, last played ${describeDay(lastPlayedAt, now).toLowerCase()}` : ''}`;

/** A few to-dos of each game being played. The other games can wait in a box that starts shut. */
export default function TodosScreen() {
  const todos = useTodos();
  const games = useGames();
  const running = useRunningGame();
  const open = useOpenSessions();
  const picked = useNowPicked();
  if (!todos || !games || running === undefined || !open || picked === undefined) return <Screen />;
  return <Todos todos={todos} games={games} playing={nowPlaying(games, running?.gameId, open, picked)} />;
}

/** The to-dos of every game: those being played each in a box, and the others together below. */
function Todos({ todos, games, playing }: { todos: Entry[]; games: Game[]; playing: Game[] }) {
  const now = useToday();
  const { failed, toggle, count, swipes, hold, menu } = useEntryActions(todos);
  /** Ticked a moment ago, so no longer among the open ones. */
  const [leaving, setLeaving] = useState<Entry[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const all = [...todos, ...leaving.filter(({ id }) => !todos.some((todo) => todo.id === id))];
  const groups = groupTodos(all, games, playing);
  // Only what was there at the start, so ticking one never brings up another.
  const [first] = useState(() => firstTodos([...groups.playing, ...groups.waiting]));
  const cutPlaying = useShowMore(gamesAtFirst)(groups.playing);
  const cutWaiting = useShowMore(gamesAtFirst)(groups.waiting);

  // A ticked line stays a moment, so the player sees which one it was.
  const actions = {
    onToggle: (todo: Entry) => {
      if (todo.doneAt) return;
      void toggle(todo);
      if (isMotionReduced()) return;
      setLeaving((list) => [
        ...list.filter(({ id }) => id !== todo.id),
        { ...todo, doneAt: new Date().toISOString() },
      ]);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setLeaving([]), staysMs);
    },
    onCount: (todo: Entry, amount: number) => void count(todo, amount),
    swipes,
    onHold: hold,
  };
  const add = (game: Game) => writeEntry({ id: game.id, kind: 'todo' });

  const waiting = 'waiting';
  const boxes: Record<string, string> = {};
  const children: Record<string, React.ReactNode> = {};
  for (const { game, todos: own } of cutPlaying.shown) {
    boxes[game.id] = game.title;
    children[game.id] = (
      <Panel
        label={game.title}
        menu={[
          { label: 'Open game', onPress: () => openGame(game.id) },
          { label: '+ To-do', onPress: () => add(game) },
        ]}>
        <CoverBeside game={game}>
          <TodoList
            todos={own}
            first={first}
            end={{
              label: '+ To-do',
              hint: `Add a to-do to ${game.title}`,
              onPress: () => add(game),
            }}
            {...actions}
          />
        </CoverBeside>
      </Panel>
    );
  }
  if (groups.waiting.length > 0) {
    boxes[waiting] = 'Not playing now';
    children[waiting] = (
      <Panel label="Not playing now">
        <WaitingGames
          groups={cutWaiting.shown}
          first={first}
          describe={(game) => describeWaiting(game, now)}
          mark={({ playState }) => <StatusTag state={playState} />}
          {...actions}
        />
        {cutWaiting.moreLabel && (
          <Button label={cutWaiting.moreLabel} kind="quiet" small onPress={cutWaiting.showMore} />
        )}
      </Panel>
    );
  }

  return (
    <BoxPage
      name="todos"
      pairs
      boxes={boxes}
      startShut={[waiting]}
      top={
        <>
          <BackLink onPress={() => leavePage('/inbox')} />
          <AppText variant="screenTitle">To-dos</AppText>
          <AppText tone="onBackgroundMuted">
            {groups.playing.length > 0
              ? 'From the games you’re playing'
              : groups.waiting.length > 0
                ? 'Nothing to do in the games you’re playing.'
                : 'Nothing to do. What you want to do next in a game shows here once you write it down.'}
          </AppText>
          {menu}
          {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        </>
      }
      bottom={
        <>
          {cutPlaying.moreLabel && (
            <Button label={cutPlaying.moreLabel} kind="quiet" onPress={cutPlaying.showMore} />
          )}
          {groups.hasOver && (
            <AppText variant="small" tone="onBackgroundMuted">
              Games you’ve beaten or dropped keep their to-dos on their own pages.
            </AppText>
          )}
        </>
      }>
      {children}
    </BoxPage>
  );
}
