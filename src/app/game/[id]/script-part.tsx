import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Gone } from '@/components/missing-game';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { backTo, openTab } from '@/components/world-links';
import { partIdeas, type ScriptPart } from '@/domain/script';
import { useDraft } from '@/state/drafts';
import { useGame, useJournal, useScript } from '@/state/journal-provider';

/** The name of a part of a script. Without `part` it adds one. */
export default function ScriptPartScreen() {
  const { id, part: which } = useLocalSearchParams<{ id: string; part?: string }>();
  const game = useGame(id);
  const page = useScript(id);
  const draft = useDraft<string>(`script-part/${id}/${which ?? 'new'}`);
  const close = () => backTo(() => openTab(id, 'script'));
  if (!game || !page || draft.saved === undefined) return <Screen />;
  const part = page.script?.parts.find((one) => one.id === which);
  if (!page.script || (which && !part)) {
    return (
      <FormScreen title={game.title} onCancel={close}>
        <Gone text="This part is no longer here." />
      </FormScreen>
    );
  }
  return (
    <PartForm
      gameId={id}
      heading={game.title}
      part={part}
      ideas={part ? [] : partIdeas(page.script.parts)}
      start={draft.saved ?? part?.title ?? ''}
      draft={draft}
      onClose={close}
    />
  );
}

type Props = {
  gameId: string;
  heading: string;
  part: ScriptPart | undefined;
  ideas: string[];
  start: string;
  draft: ReturnType<typeof useDraft<string>>;
  onClose: () => void;
};

function PartForm({ gameId, heading, part, ideas, start, draft, onClose }: Props) {
  const { scripts } = useJournal();
  const { saving, problem, run, clearProblem } = useSave();
  const [title, setTitle] = useState(start);
  const change = (next: string) => {
    setTitle(next);
    clearProblem();
    draft.keep(next);
  };
  const save = () =>
    void run(async () => {
      if (part) await scripts.renamePart(part.id, title);
      else await scripts.addPart(gameId, title);
      await draft.clear();
      onClose();
    });
  const disabled = saving || !title.trim();
  return (
    <FormScreen
      title={heading}
      onCancel={() => {
        void draft.clear();
        onClose();
      }}
      save={{ problem, disabled, onPress: save }}>
      <Panel main label={part ? 'Rename part' : 'New part'}>
        <Field
          label="What is this part called?"
          placeholder="Music, Bosses, My favorite moment"
          autoCorrect
          autoCapitalize="sentences"
          maxLength={60}
          value={title}
          onChangeText={change}
        />
        {ideas.length > 0 && (
          <>
            <AppText variant="small">Or one of these</AppText>
            <Chips accessibilityRole="radiogroup">
              {ideas.map((idea) => (
                <Chip
                  key={idea}
                  role="radio"
                  label={idea}
                  selected={title === idea}
                  onPress={() => change(idea)}
                />
              ))}
            </Chips>
          </>
        )}
        <Problem text={problem} />
        <Button label="Save" disabled={disabled} onPress={save} />
      </Panel>
    </FormScreen>
  );
}
