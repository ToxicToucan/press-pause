/** Changes a note that has no game yet. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { mainTabs } from '@/config/main-tabs';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useInbox } from '@/state/records';
import { play } from '@/state/sounds';

/** Changes the words of a note that has no game yet. */
export default function UnfiledFormScreen() {
  const { note: id } = useLocalSearchParams<{ note: string }>();
  const { inbox } = useJournal();
  const notes = useInbox();
  const draft = useDraft<string>(`unfiled/${id}`);
  const close = () => leavePage('/inbox');
  const cancel = useCancel(draft, close);
  if (!notes || draft.saved === undefined) return <Screen />;
  const note = notes.find((item) => item.id === id);
  return (
    <FormScreen title={mainTabs.inbox} onCancel={cancel}>
      {note ? (
        <WordsForm
          id={note.id}
          start={draft.saved ?? note.text}
          onDraft={draft.keep}
          onSave={async (text) => {
            await inbox.edit(note.id, text);
            play('file');
            await draft.clear();
            close();
          }}
        />
      ) : (
        <GoneNotice text="This is no longer here. It may have a game now." />
      )}
    </FormScreen>
  );
}

type Props = {
  id: string;
  start: string;
  onDraft: (text: string) => void;
  onSave: (text: string) => Promise<void>;
};

/** The box to change a note without a game. */
function WordsForm({ id, start, onDraft, onSave }: Props) {
  const [text, setText] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  return (
    <Panel main label="Note">
      <Field
        label="Note text"
        hideLabel
        autoCorrect
        autoCapitalize="sentences"
        lines={6}
        fills
        page={{ kind: 'thought', id }}
        value={text}
        onChangeText={(next) => {
          setText(next);
          clearProblem();
          onDraft(next);
        }}
      />
      <Problem text={problem} />
      <Button
        label="Save"
        disabled={saving}
        why={!text.trim() && 'Write something first.'}
        onPress={() => void run(() => onSave(text))}
      />
    </Panel>
  );
}
