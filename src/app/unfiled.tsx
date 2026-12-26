import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button } from '@/components/button';
import { FilingRows, type Filing } from '@/components/filing-rows';
import { Problem, useSave } from '@/components/form-screen';
import { Menu } from '@/components/menu';
import { Gone } from '@/components/missing-game';
import { Panel } from '@/components/panel';
import { DeleteButton, useLeaveWhenGone } from '@/components/read/record';
import { Passages, ReadingPage, useReading } from '@/components/reading';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo } from '@/components/world-links';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/dates';
import { fileAs, filedIn } from '@/domain/memo';
import { nothingToRead, readTexts } from '@/domain/reading';
import { useGames, useInbox, useJournal } from '@/state/journal-provider';
import type { Thought } from '@/storage/inbox';

/** A note that has no game yet: read it, hear it, change it, or give it a game. */
export default function UnfiledScreen() {
  const { note: id, play } = useLocalSearchParams<{ note: string; play?: string }>();
  const { inbox } = useJournal();
  const notes = useInbox();
  const note = notes && (notes.find((item) => item.id === id) ?? null);
  const [isMoving, setIsMoving] = useState(false);
  const words = note ? readTexts([['text', null, note.text]]) : nothingToRead;
  const reading = useReading(words, play === 'yes');
  const back = useCallback(() => backTo(() => router.replace('/inbox')), []);
  useLeaveWhenGone(note === undefined ? undefined : note !== null, back);
  if (note === undefined) return <Screen />;
  return (
    <ReadingPage
      title={mainTabs.inbox}
      reading={reading}
      onBack={back}
      onEdit={
        note ? () => router.push({ pathname: '/unfiled-form', params: { note: note.id } }) : undefined
      }>
      {!note ? (
        <Gone text="This is no longer here. It may have a game now." />
      ) : (
        <>
          <Panel main label="Note" note={describeDay(note.createdAt)}>
            <Passages {...reading} passages={words.passages} />
          </Panel>
          <Button label="Move to a game" kind="outline" onPress={() => setIsMoving(true)} />
          <DeleteButton
            said="Deleted"
            remove={() => inbox.remove(note.id)}
            restore={() => inbox.restore(note.id)}
          />
          {isMoving && <MoveMenu note={note} onClose={() => setIsMoving(false)} />}
        </>
      )}
    </ReadingPage>
  );
}

function MoveMenu({ note, onClose }: { note: Thought; onClose: () => void }) {
  const { inbox, ownTabs } = useJournal();
  const games = useGames() ?? [];
  const offerUndo = useUndo();
  const [filing, setFiling] = useState<Filing>({ gameId: null, category: 'note' });
  const { saving, problem, run } = useSave();
  const game = games.find(({ id }) => id === filing.gameId);
  return (
    <Menu title="Move to a game" onClose={onClose}>
      <FilingRows filing={filing} onChange={(part) => setFiling({ ...filing, ...part })} mustPick />
      <Problem text={problem} />
      <Button
        label="Move"
        disabled={saving || !game}
        onPress={() =>
          void run(async () => {
            if (!game) return;
            const own = await ownTabs.list(game.id);
            const entryId = await inbox.move(note.id, game.id, fileAs(filing.category, own));
            offerUndo(`Moved to ${game.title}, ${filedIn(filing.category, own)}`, () =>
              inbox.undoMove(note.id, entryId),
            );
            onClose();
          })
        }
      />
    </Menu>
  );
}
