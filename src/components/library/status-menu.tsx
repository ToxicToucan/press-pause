/** Changes a game's play state, and its marks such as Favorite. */

import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/basics/dates';
import { playStates, type Game, type PlayState } from '@/domain/games/game';
import { stateOf } from '@/domain/games/kinds';
import { countFinished } from '@/domain/app/player';
import { useJournal } from '@/state/journal-context';
import { useStateHistory } from '@/state/records';
import { useToday } from '@/state/today';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';
import { Menu } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';

import { FinishedGame, sayFinished } from './finished-game';
import { StatusTag } from './status-tag';

/** `value` is null for games that differ. */
type ChoicesProps = { value: PlayState | null; onChange: (state: PlayState) => void };

/** All play states, to pick one. */
export function StatusChoices({ value, onChange }: ChoicesProps) {
  return (
    <Chips accessibilityRole="radiogroup">
      {(Object.keys(playStates) as PlayState[]).map((state) => (
        <Chip
          key={state}
          role="radio"
          label={playStates[state]}
          mark={<StatusTag state={state} size={20} />}
          selected={value === state}
          onPress={() => onChange(state)}
        />
      ))}
    </Chips>
  );
}

type MarkProps = {
  favorite: boolean;
  queued: boolean;
  onFavorite: () => void;
  onQueue: () => void;
  /** What else goes in the same row. */
  children?: ReactNode;
};

/** Favorite and Up next, which go together with any play state. */
export function MarkChoices({ favorite, queued, onFavorite, onQueue, children }: MarkProps) {
  return (
    <Chips>
      <Chip
        role="checkbox"
        label="Favorite"
        mark={<StatusTag state="favorite" size={20} />}
        selected={favorite}
        onPress={onFavorite}
      />
      <Chip
        role="checkbox"
        label="Up next"
        mark={<StatusTag state="upNext" size={20} />}
        selected={queued}
        onPress={onQueue}
      />
      {children}
    </Chips>
  );
}

/** Turns Favorite or Up next on or off for one game, and offers to take it back. */
export function useMarkChange() {
  const { games } = useJournal();
  const offerUndo = useUndo();
  async function toggleFavorite(game: Game) {
    const { id, title, favorite } = game;
    await games.setStatus(id, { favorite: !favorite });
    offerUndo(
      favorite ? `Removed ${title} from favorites` : `Added ${title} to favorites`,
      () => games.setStatus(id, { favorite }),
      { again: () => toggleFavorite(game) },
    );
  }
  async function toggleQueued(game: Game) {
    const { id, title, queuePosition } = game;
    const again = () => toggleQueued(game);
    if (queuePosition === null) {
      await games.setQueued(id, true);
      offerUndo(`Added ${title} to Up next`, () => games.setQueued(id, false), { again });
      return;
    }
    // Taking a game out and back again keeps its place in line.
    const line = (await games.list())
      .filter((one) => one.queuePosition !== null)
      .sort((a, b) => (a.queuePosition ?? 0) - (b.queuePosition ?? 0))
      .map((one) => one.id);
    await games.setQueued(id, false);
    offerUndo(`Took ${title} out of Up next`, () => games.saveQueue(line), { again });
  }
  return { toggleFavorite, toggleQueued };
}

/** Saves a new play state and offers the old one back. */
export function useStatusChange() {
  const { games, player, settings } = useJournal();
  const offerUndo = useUndo();
  /**
   * `also` is what changed together with it: words for the message, how to take it back, before the play
   * state, and how to do all of it once more.
   */
  return async function change(
    game: Game,
    playState: PlayState,
    also?: { words?: string; undo: () => Promise<unknown>; again?: () => unknown },
  ): Promise<void> {
    const { id, title, playState: before, finishedOn } = game;
    const again = also ? also.again : () => change(game, playState);
    if (playState === before) return;
    const counts = playState === 'beaten' && (await settings.get('player')) !== 'off';
    const finished = counts ? await player.finished() : null;
    const after = await games.setStatus(id, { playState });
    // Says so when Finished on was filled in.
    const day = after.finishedOn !== null && after.finishedOn !== finishedOn ? ' today' : '';
    const message = `${title}: ${stateOf(after)}${day}${also?.words ? `. ${also.words}` : ''}`;
    const undo = async () => {
      await also?.undo();
      await games.undoState(id, before);
    };
    const now = finished && (await player.read());
    // One from before it was added is a quiet head start, and one that was finished already adds nothing.
    if (!now || now.finished.played === finished.played) return offerUndo(message, undo, { again });
    const count = countFinished(now.finished);
    offerUndo(`${message}. ${sayFinished(count)}`, undo, {
      again,
      body: <FinishedGame message={message} count={count} look={now.look} />,
    });
  };
}

/** A small shape for how far along a game is. Tap it to change that, or to put the game on a list. */
export function StatusBadge({
  game,
  children,
}: {
  game: Game;
  /** Drawn in place of the small tag, where the ones beside it are larger. */
  children?: ReactNode;
}) {
  const change = useStatusChange();
  const { toggleFavorite, toggleQueued } = useMarkChange();
  const offer = useUndo();
  const [isOpen, setIsOpen] = useState(false);
  const { playState } = game;

  // The menu closes at once and the save goes on behind it. If that fails, it offers to try again.
  async function pick(save: () => Promise<void>) {
    setIsOpen(false);
    try {
      await save();
    } catch {
      offer("That didn't save", save, 'Try again');
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Status, ${stateOf(game)}`}
        accessibilityHint="Changes how far along this game is, Favorite and Up next"
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => [!children && styles.badge, pressed && styles.pressed]}>
        {children ?? <StatusTag state={playState} size={30} />}
      </Pressable>
      {isOpen && (
        <Menu title={game.title} onClose={() => setIsOpen(false)}>
          <StatusChoices value={playState} onChange={(next) => void pick(() => change(game, next))} />
          <View style={styles.lists}>
            <AppText variant="small">Lists</AppText>
            <MarkChoices
              favorite={game.favorite}
              queued={game.queuePosition !== null}
              onFavorite={() => void pick(() => toggleFavorite(game))}
              onQueue={() => void pick(() => toggleQueued(game))}
            />
          </View>
          <StateHistory gameId={game.id} />
        </Menu>
      )}
    </>
  );
}

/** Fits under the choices, also on a small phone. */
const shownStates = 6;

/** How its play state changed, newest first. */
function StateHistory({ gameId }: { gameId: string }) {
  const changes = useStateHistory(gameId);
  const now = useToday();
  if (!changes || changes.length === 0) return null;
  return (
    <View>
      <AppText variant="small" accessibilityRole="header">
        Play state history
      </AppText>
      {changes.slice(0, shownStates).map(({ id, state, at }) => (
        <View
          key={id}
          accessible
          accessibilityLabel={`${playStates[state]}, ${describeDay(at, now)}`}
          style={styles.change}>
          <StatusTag state={state} size={20} />
          <AppText style={styles.state}>{playStates[state]}</AppText>
          <AppText variant="small">{describeDay(at, now)}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Small to look at, full size to tap.
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  lists: { gap: space.sm },
  change: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  state: { flex: 1 },
  pressed: { opacity: 0.6 },
});
