import { useEffect, useRef, useState } from 'react';
import { Keyboard, View, type TextInputInstance } from 'react-native';

import { useJournal, useRuns } from '@/state/journal-provider';
import { space } from '@/theme';
import { useLayout, useScreenInsets } from '@/theme/layout';

import { AppText } from './app-text';
import { Field } from './field';
import { FindsTab } from './finds-tab';
import { Panel } from './panel';

type Props = {
  gameId: string;
  /** Moves the page up by this much. */
  onScrollBy: (distance: number) => void;
};

/** Tabs in a row stay on top of the page as it moves up. */
const tabRowHeight = 60;

/** While the keys are up, the box takes exactly the room above them, so the line being written always shows. */
function useRoomAboveKeys(onScrollBy: Props['onScrollBy']) {
  const box = useRef<TextInputInstance>(null);
  const isWriting = useRef(false);
  const [keys, setKeys] = useState<{ room: number; height: number } | null>(null);
  const { inClockStrip } = useLayout();
  const top = useScreenInsets().top + space.sm + (inClockStrip ? 0 : tabRowHeight);
  const scrollBy = useRef(onScrollBy);
  useEffect(() => {
    scrollBy.current = onScrollBy;
  });

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      if (!isWriting.current) return;
      const room = Math.max(120, endCoordinates.screenY - top - space.sm);
      setKeys({ room, height: endCoordinates.height });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeys(null));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [top]);

  // The page can only move this far once the room below the box is there.
  const isUp = keys !== null;
  useEffect(() => {
    if (!isUp) return;
    const next = requestAnimationFrame(() =>
      box.current?.measureInWindow((_x, y) => scrollBy.current(y - top)),
    );
    return () => cancelAnimationFrame(next);
  }, [isUp, top]);

  const [focus] = useState(() => ({
    onFocus: () => {
      isWriting.current = true;
    },
    onBlur: () => {
      isWriting.current = false;
    },
  }));
  return { box, focus, keys };
}

/** One page to write on for a game. Every letter is saved, so there is no Save button. */
export function NotesPage({ gameId, onScrollBy }: Props) {
  const { box, focus, keys } = useRoomAboveKeys(onScrollBy);
  const { games } = useJournal();
  const runs = useRuns(gameId);
  const [text, setText] = useState<string>();
  const [problem, setProblem] = useState<'read' | 'save' | null>(null);
  /** The newest writing is the one that counts, whichever answer comes last. */
  const latest = useRef(0);

  useEffect(() => {
    let stopped = false;
    // Reads wait for the writes before them, so this always finds the last letter.
    games.findNotes(gameId).then(
      (saved) => !stopped && setText(saved),
      () => !stopped && setProblem('read'),
    );
    return () => {
      stopped = true;
    };
  }, [games, gameId]);

  function write(next: string) {
    setText(next);
    const turn = ++latest.current;
    games.setNotes(gameId, next).then(
      () => turn === latest.current && setProblem(null),
      () => turn === latest.current && setProblem('save'),
    );
  }

  return (
    <>
      <Panel main label="Notepad" fills={!keys}>
        {problem === 'read' && <AppText tone="danger">These notes can&apos;t be read right now.</AppText>}
        {problem === 'save' && (
          <AppText tone="danger" accessibilityLiveRegion="polite">
            That didn&apos;t save. It tries again when you type.
          </AppText>
        )}
        {text !== undefined && (
          <Field
            ref={box}
            {...focus}
            label="Notes"
            hideLabel
            lines={6}
            height={keys?.room}
            fills={!keys}
            autoCorrect
            autoCapitalize="sentences"
            placeholder="Write anything."
            value={text}
            onChangeText={write}
            gameId={gameId}
          />
        )}
        <AppText variant="small">
          {runs && runs.length > 1
            ? 'Saved as you type. This page is the same in every playthrough.'
            : 'Saved as you type.'}
        </AppText>
      </Panel>
      <FindsTab gameId={gameId} group={null} />
      {keys && <View style={{ height: keys.height }} />}
    </>
  );
}
