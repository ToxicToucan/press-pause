import { useEffect, useRef, useState } from 'react';

import { useJournal, useRuns } from '@/state/journal-provider';

import { AppText } from './app-text';
import { Field } from './field';
import { Panel } from './panel';

/** One page to write on for a game. Every letter is saved, so there is no Save button. */
export function NotesPage({ gameId }: { gameId: string }) {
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
    <Panel main label="Notes">
      {problem === 'read' && <AppText tone="danger">These notes can&apos;t be read right now.</AppText>}
      {problem === 'save' && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t save. It tries again when you type.
        </AppText>
      )}
      {text !== undefined && (
        <Field
          label="Notes"
          hideLabel
          lines={12}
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
  );
}
