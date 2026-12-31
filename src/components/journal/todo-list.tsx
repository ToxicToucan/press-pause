/** To-dos of several games on one page. */

import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { describeCount } from '@/domain/journal/counter';
import { checklistOf, wordsOf, type Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { splitTodos, type FirstTodos, type GameTodos } from '@/domain/games/todos';
import { space, useStyles, type Theme } from '@/theme';
import { useLargeText } from '@/theme/layout';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check-row';
import { Cover } from '@/components/pictures/cover';
import { useShakeThenHold } from '@/components/touch/motion';
import { openGame } from '@/components/library/game-card';
import { SwipeRow, type SwipeButton } from '@/components/touch/swipe-row';
import { openRead } from './game-routes';

/** What can be done to any of them, by whoever shows the page. */
type TodoActions = {
  onToggle: (todo: Entry) => void;
  onCount: (todo: Entry, amount: number) => void;
  /** The buttons that a swipe to the left shows. */
  swipes: (todo: Entry) => SwipeButton[];
  onHold: (todo: Entry) => void;
};

/** How far along it is and where, in one line. Its own page has the rest. */
function aboutOf({ goalAt, pinned, place, steps, hidden }: Entry): string {
  const list = checklistOf(steps);
  return [
    goalAt && 'Goal',
    pinned && 'Pinned',
    list && `${list.done} of ${list.total} steps`,
    place,
    hidden.length > 0 && 'Something hidden',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** One to-do in the list. */
function TodoRow({ todo, isFirst, ...on }: TodoActions & { todo: Entry; isFirst: boolean }) {
  const styles = useStyles(makeStyles);
  const held = useShakeThenHold(() => on.onHold(todo));
  // Empty lines are left out, or a to-do could be mostly air.
  const words = wordsOf(todo).replace(/\n\s*\n/g, '\n');
  const about = aboutOf(todo);
  const { counter } = todo;
  const isDone = Boolean(todo.doneAt);
  const count = counter.count === null ? null : describeCount(counter);
  return (
    <SwipeRow
      right={isDone ? undefined : { label: 'Finished', onDo: () => on.onToggle(todo) }}
      left={on.swipes(todo)}>
      <Animated.View style={[styles.row, !isFirst && styles.line, held.style]}>
        <Check done={isDone} label={`Finished: ${words}`} onPress={() => on.onToggle(todo)} />
        <View style={styles.fill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[words, count, about].filter(Boolean).join('. ')}
            accessibilityHint="Opens it to read, hear or change"
            onPress={() => openRead({ id: todo.gameId, entry: todo.id })}
            onLongPress={held.hold}
            style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
            <AppText numberOfLines={3} tone={isDone ? 'textMuted' : 'text'} style={isDone && styles.done}>
              {words}
            </AppText>
            {about !== '' && <AppText variant="small">{about}</AppText>}
          </Pressable>
          {count !== null && (
            <View style={styles.count}>
              <AppText variant="small" style={styles.countWords}>
                {count}
              </AppText>
              <Button
                label={`+${counter.step}`}
                accessibilityLabel={`Add ${counter.step} to ${words}`}
                kind="quiet"
                small
                onPress={() => on.onCount(todo, counter.step)}
              />
            </View>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${words}`}
          onPress={() => on.onHold(todo)}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <AppText variant="control" tone="textMuted">
            ...
          </AppText>
        </Pressable>
      </Animated.View>
    </SwipeRow>
  );
}

/** A few to-dos of one game, and the way to the rest of them. */
export function TodoList({
  todos,
  first,
  end,
  ...on
}: TodoActions & {
  todos: Entry[];
  first: FirstTodos;
  /** What stands beside "4 more". */
  end: { label: string; hint: string; onPress: () => void };
}) {
  const styles = useStyles(makeStyles);
  const [showsAll, setShowsAll] = useState(false);
  // The first few are in sight and the rest is one tap away.
  const { shown, others } = splitTodos(todos, first);
  const rows = showsAll ? [...shown, ...others] : shown;
  return (
    <View>
      {rows.map((todo, index) => (
        <TodoRow key={todo.id} todo={todo} isFirst={index === 0} {...on} />
      ))}
      {rows.length === 0 && <AppText tone="textMuted">These are done.</AppText>}
      <View style={styles.end}>
        {others.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showsAll }}
            onPress={() => setShowsAll(!showsAll)}
            style={styles.link}>
            <AppText tone="link">{showsAll ? 'Show fewer' : `${others.length} more`}</AppText>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={end.hint}
          onPress={end.onPress}
          style={styles.link}>
          <AppText tone="link">{end.label}</AppText>
        </Pressable>
      </View>
    </View>
  );
}

/** The cover beside the to-dos. It opens the game, and large letters need its room. */
export function CoverBeside({ game, children }: { game: Game; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const isLarge = useLargeText();
  if (isLarge) return children;
  return (
    <View style={styles.beside}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${game.title}`}
        onPress={() => openGame(game.id)}
        style={({ pressed }) => [styles.cover, pressed && styles.pressed]}>
        <Cover game={game} />
      </Pressable>
      <View style={styles.fill}>{children}</View>
    </View>
  );
}

/** Games that can wait: only their names, until one is tapped. */
export function WaitingGames({
  groups,
  first,
  describe,
  mark,
  ...on
}: TodoActions & {
  groups: GameTodos[];
  first: FirstTodos;
  describe: (game: Game) => string;
  mark: (game: Game) => React.ReactNode;
}) {
  const styles = useStyles(makeStyles);
  // Which games are folded out. It isn't saved, so the page starts tidy.
  const [open, setOpen] = useState<readonly string[]>([]);
  return (
    <View>
      {groups.map(({ game, todos }, index) => {
        const isOpen = open.includes(game.id);
        return (
          <View key={game.id} style={index > 0 && styles.line}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${game.title}, ${describe(game)}`}
              onPress={() => setOpen(isOpen ? open.filter((id) => id !== game.id) : [...open, game.id])}
              style={({ pressed }) => [styles.game, pressed && styles.pressed]}>
              {mark(game)}
              <View style={styles.fill}>
                <AppText numberOfLines={2}>{game.title}</AppText>
                <AppText variant="small">{describe(game)}</AppText>
              </View>
              <AppText variant="control" tone="textMuted">
                {isOpen ? '-' : '+'}
              </AppText>
            </Pressable>
            {isOpen && (
              <TodoList
                todos={todos}
                first={first}
                end={{
                  label: 'Open game',
                  hint: `Open ${game.title}`,
                  onPress: () => openGame(game.id),
                }}
                {...on}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1 },
    beside: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    cover: { width: 52, paddingTop: space.xs },
    row: { flexDirection: 'row' },
    line: { borderTopWidth: 1, borderColor: colors.panelLine },
    words: {
      minHeight: 48,
      justifyContent: 'center',
      paddingVertical: space.sm,
    },
    done: { textDecorationLine: 'line-through' },
    count: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingBottom: space.sm,
    },
    countWords: { flex: 1 },
    more: {
      width: 40,
      height: 44,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    end: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      columnGap: space.md,
    },
    link: { minHeight: 44, justifyContent: 'center' },
    game: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingVertical: space.xs,
    },
    pressed: { opacity: 0.6 },
  });
