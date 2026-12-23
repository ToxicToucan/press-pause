import { useState } from 'react';
import { View } from 'react-native';

import { playStates, type Game, type PlayState } from '@/domain/game';
import { useJournal } from '@/state/journal-provider';
import { useTheme } from '@/theme';

import { Button } from './button';
import { Chip, Chips } from './chip';
import { Menu } from './menu';
import { useUndo } from './undo';

type ChoicesProps = { value: PlayState; onChange: (state: PlayState) => void };

export function StatusChoices({ value, onChange }: ChoicesProps) {
  return (
    <Chips accessibilityRole="radiogroup">
      {(Object.keys(playStates) as PlayState[]).map((state) => (
        <Chip
          key={state}
          role="radio"
          label={playStates[state]}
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
  return async ({ id, title, playState: before }: Game, playState: PlayState) => {
    if (playState === before) return;
    await games.setStatus(id, { playState });
    offerUndo(`${title}: ${playStates[playState]}`, () => games.setStatus(id, { playState: before }));
  };
}

/** Says how far along a game is, and changes it. */
export function StatusButton({ game }: { game: Game }) {
  const { status } = useTheme();
  const change = useStatusChange();
  const [isOpen, setIsOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const { playState } = game;
  const label = playStates[playState];

  async function pick(next: PlayState) {
    setIsOpen(false);
    setFailed(false);
    try {
      await change(game, next);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Button
        label={failed ? "That didn't save" : label}
        kind="quiet"
        small
        icon={
          playState === 'notStarted'
            ? undefined
            : () => <View style={{ width: 12, height: 12, backgroundColor: status[playState].fill }} />
        }
        accessibilityLabel={`Status, ${label}`}
        accessibilityHint="Changes how far along this game is"
        onPress={() => setIsOpen(true)}
      />
      {isOpen && (
        <Menu title={game.title} onClose={() => setIsOpen(false)}>
          <StatusChoices value={playState} onChange={(next) => void pick(next)} />
        </Menu>
      )}
    </>
  );
}
