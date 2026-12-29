/** Which to-dos of which games show on the page To-dos. */

import { sortEntries, type Entry } from "./entry";
import type { Game } from "@/domain/games/game";
import { filterGames, sortGames } from "@/domain/games/library";

/** How many a game shows at once, so that a page of them never feels like a list of chores. */
const todosAtFirst = 3;

/** The to-dos of one game: its goals in the order they were set, then as on its own page. A ticked one stays put. */
function sortTodos(entries: Entry[]): Entry[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const todos = sortEntries(
    entries.map((entry) => ({ ...entry, doneAt: null })),
  ).todos.map(({ id }) => byId.get(id)!);
  const goals = todos
    .filter(({ goalAt }) => goalAt)
    .sort((a, b) => a.goalAt!.localeCompare(b.goalAt!));
  return [...goals, ...todos.filter(({ goalAt }) => !goalAt)];
}

export type GameTodos = { game: Game; todos: Entry[] };

/**
 * The to-dos of every game, by game. `playing` are the games being played, in the order to show them.
 * What is on hold or not really started can wait, and a game that is over only says that it has some.
 */
export function groupTodos(entries: Entry[], games: Game[], playing: Game[]) {
  const byGame = new Map<string, Entry[]>();
  for (const entry of entries)
    byGame.set(entry.gameId, [...(byGame.get(entry.gameId) ?? []), entry]);
  const withTodos = (list: Game[]): GameTodos[] =>
    list.flatMap((game) => {
      const own = byGame.get(game.id);
      return own ? [{ game, todos: sortTodos(own) }] : [];
    });
  const rest = filterGames(games, "all").filter(
    ({ id }) => !playing.some((game) => game.id === id),
  );
  const isOver = ({ playState }: Game) =>
    playState === "beaten" || playState === "dropped";
  return {
    playing: withTodos(playing),
    waiting: withTodos(
      (["onHold", "started", "notStarted"] as const).flatMap((state) =>
        sortGames(filterGames(rest, state), "lastPlayed"),
      ),
    ),
    hasOver: rest.some((game) => isOver(game) && byGame.has(game.id)),
  };
}

/** What was there when the page opened, and which ones each game showed. */
export type FirstTodos = {
  known: ReadonlySet<string>;
  shown: ReadonlySet<string>;
};

export const firstTodos = (groups: GameTodos[]): FirstTodos => ({
  known: new Set(groups.flatMap(({ todos }) => todos.map(({ id }) => id))),
  shown: new Set(
    groups.flatMap(({ todos }) =>
      todos.slice(0, todosAtFirst).map(({ id }) => id),
    ),
  ),
});

/**
 * What a game shows: the ones it started with, and any that were written since. Nothing moves up when one
 * is ticked, so the list gets shorter until the page is opened again.
 */
export function splitTodos(todos: Entry[], { known, shown }: FirstTodos) {
  const isShown = ({ id }: Entry) => shown.has(id) || !known.has(id);
  return {
    shown: todos.filter(isShown),
    others: todos.filter((todo) => !isShown(todo)),
  };
}
