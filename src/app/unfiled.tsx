/** Reads a note that has no game yet. */

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { Button } from '@/components/ui/button';
import { GoneNotice } from '@/components/ui/missing-game';
import { MoveMenu } from '@/components/journal/move-menu';
import { Panel } from '@/components/page/panel';
import { DeleteButton, useLeaveWhenGone } from '@/components/read/read-record';
import { Passages, ReadingPage, useReading } from '@/components/read/reading';
import { Screen } from '@/components/page/screen';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/basics/dates';
import { textDocument } from '@/domain/writing/document';
import { nothingToRead, readTexts } from '@/domain/writing/reading';
import { useJournal } from '@/state/journal-context';
import { useInbox } from '@/state/records';
import { useToday } from '@/state/today';

/** A note that has no game yet: read it, hear it, change it, or give it a game. */
export default function UnfiledScreen() {
  const { note: id, play } = useLocalSearchParams<{ note: string; play?: string }>();
  const { inbox } = useJournal();
  const notes = useInbox();
  const now = useToday();
  const note = notes && (notes.find((item) => item.id === id) ?? null);
  const [isMoving, setIsMoving] = useState(false);
  const words = note ? readTexts([['text', null, note.text]]) : nothingToRead;
  const reading = useReading(words, play === 'yes');
  const back = useCallback(() => leavePage('/inbox'), []);
  useLeaveWhenGone(note === undefined ? undefined : note !== null, back);
  if (note === undefined) return <Screen />;
  return (
    <ReadingPage
      title={mainTabs.inbox}
      reading={reading}
      onBack={back}
      file={note ? textDocument(note.text) : undefined}
      onEdit={note ? () => router.push({ pathname: '/unfiled-form', params: { note: note.id } }) : undefined}>
      {!note ? (
        <GoneNotice text="This is no longer here. It may have a game now." />
      ) : (
        <>
          <Panel main label="Note" note={describeDay(note.createdAt, now)}>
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
