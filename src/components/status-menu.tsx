import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { playStates, type Game, type PlayState } from '@/domain/game';
import { useJournal } from '@/state/journal-provider';

import { Chip, Chips } from './chip';
import { Menu } from './menu';
import { StatusTag } from './status-tag';
import { useUndo } from './undo';

/** `value` is null for games that differ. */
type ChoicesProps = { value: PlayState | null; onChange: (state: PlayState) => void };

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

/** Saves a new play state and offers the old one back. */
export function useStatusChange() {
  const { games } = useJournal();
  const offerUndo = useUndo();
  return async ({ id, title, playState: before, finishedOn }: Game, playState: PlayState) => {
    if (playState === before) return;
    const after = await games.setStatus(id, { playState });
    // Says so when Finished on was filled in.
    const day = after.finishedOn !== null && after.finishedOn !== finishedOn ? ' today' : '';
    offerUndo(`${title}: ${playStates[playState]}${day}`, () => games.undoState(id, before));
  };
}

/** A small shape for how far along a game is. Tap it to change that. */
export function StatusBadge({ game }: { game: Game }) {
  const change = useStatusChange();
  const offer = useUndo();
  const [isOpen, setIsOpen] = useState(false);
  const { playState } = game;

  async function pick(next: PlayState) {
    setIsOpen(false);
    try {
      await change(game, next);
    } catch {
      offer("That didn't save", () => change(game, next), 'Try again');
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Status, ${playStates[playState]}`}
        accessibilityHint="Changes how far along this game is"
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => [styles.badge, pressed && styles.pressed]}>
        <StatusTag state={playState} size={30} />
      </Pressable>
      {isOpen && (
        <Menu title={game.title} onClose={() => setIsOpen(false)}>
          <StatusChoices value={playState} onChange={(next) => void pick(next)} />
        </Menu>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // Small to look at, full size to tap.
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
