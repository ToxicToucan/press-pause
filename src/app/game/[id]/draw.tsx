/** Opens a drawing to go on with, or an empty sheet for a new one. The page is in components/sketch. */

import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { HiddenGate } from '@/components/journal/spoilers';
import { openTab, type DrawParams } from '@/components/journal/game-routes';
import { Screen } from '@/components/page/screen';
import { DrawPage } from '@/components/sketch/draw-page';
import { GoneNotice } from '@/components/ui/missing-game';
import { unnamedSketch } from '@/domain/sketch/sketch';
import { titleOf } from '@/domain/writing/markdown';
import type { Journal } from '@/storage/journal';
import { useJournalQuery } from '@/state/journal-query';
import { useEntry, useGame, usePenCase, useRevealed } from '@/state/records';

/** The page to draw on. It finds the drawing and the note it belongs to, and `DrawPage` does the rest. */
export default function DrawScreen() {
  const params = useLocalSearchParams<DrawParams>();
  const { id, sketch: sketchId, person, place, tab } = params;
  const game = useGame(id);
  const penCase = usePenCase();
  const sketch = useJournalQuery(
    useCallback(async (journal: Journal) => (sketchId ? journal.sketches.find(sketchId) : null), [sketchId]),
  );
  const entryId = sketch?.entryId ?? params.entry;
  const saved = useEntry(entryId ?? '');
  const revealed = useRevealed('entry', saved);
  const { record: entry } = revealed;
  const close = () => leavePage(() => openTab(id, 'journal'));

  if (!game || !penCase || sketch === undefined || entry === undefined) return <Screen />;
  if ((sketchId && !sketch) || (entryId && !entry)) {
    return (
      <Screen>
        <GoneNotice text="This drawing is no longer here." />
      </Screen>
    );
  }
  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="entry" record={saved} revealed={revealed} onCancel={close} />;
  }
  return (
    <DrawPage
      key={sketchId ?? 'new'}
      place={{
        gameId: id,
        entryId: entryId ?? null,
        note: { personIds: person ? [person] : [], placeId: place ?? null, tabId: tab ?? null },
      }}
      saved={sketch ?? undefined}
      noteName={entry && entry.text !== unnamedSketch ? titleOf(entry.text) : null}
      penCase={penCase}
      onClose={() => leavePage(close)}
    />
  );
}
