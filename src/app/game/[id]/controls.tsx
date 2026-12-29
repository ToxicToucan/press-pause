import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useCancel } from '@/components/use-cancel';
import { backTo } from '@/components/world-links';
import { useDraft } from '@/state/drafts';
import { useControls, useGame, useJournal } from '@/state/journal-provider';

/** What the buttons of a game do, in the player's own words. */
export default function ControlsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const controls = useControls(id);
  const draft = useDraft<string>(`controls/${id}`);
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  const cancel = useCancel(draft, close);
  if (!game || controls === undefined || draft.saved === undefined) return <Screen />;
  return (
    <FormScreen title={game.title} onCancel={cancel}>
      <ControlsForm
        start={draft.saved ?? controls}
        onDraft={draft.keep}
        onSave={async (text) => {
          await games.setControls(id, text);
          await draft.clear();
          close();
        }}
      />
    </FormScreen>
  );
}

type Props = { start: string; onDraft: (text: string) => void; onSave: (text: string) => Promise<void> };

function ControlsForm({ start, onDraft, onSave }: Props) {
  const [text, setText] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  return (
    <Panel main label="Controls">
      <Field
        label="What do the buttons do?"
        placeholder="Hold L2 to parry"
        autoCorrect
        autoCapitalize="sentences"
        lines={6}
        writes="plain"
        fills
        value={text}
        onChangeText={(next) => {
          setText(next);
          clearProblem();
          onDraft(next);
        }}
      />
      <AppText variant="small">One on each line. Welcome back has them too, after a long break.</AppText>
      <Problem text={problem} />
      <Button label="Save" disabled={saving} onPress={() => void run(() => onSave(text))} />
    </Panel>
  );
}
