/** Names a script or a part of it. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { openTab } from '@/components/journal/game-routes';
import { partIdeas, type Script, type ScriptPart } from '@/domain/writing/script';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useScript } from '@/state/records';

/** The name of a part of a script, or of the script with `script`. Without either it adds a part. */
export default function ScriptPartScreen() {
  const {
    id,
    part: which,
    script: named,
  } = useLocalSearchParams<{
    id: string;
    part?: string;
    script?: string;
  }>();
  const game = useGame(id);
  const page = useScript(id, which);
  const draft = useDraft<string>(named ? `script-name/${named}` : `script-part/${id}/${which ?? 'new'}`);
  const close = () => leavePage(() => openTab(id, 'script'));
  if (!game || !page || draft.saved === undefined) return <Screen />;
  const part = page.script?.parts.find((one) => one.id === which);
  const script = page.scripts.find((one) => one.id === named);
  if (!page.script || (which && !part) || (named && !script)) {
    return (
      <FormScreen title={game.title} onCancel={close}>
        <GoneNotice text={named ? 'This script is no longer here.' : 'This part is no longer here.'} />
      </FormScreen>
    );
  }
  return (
    <PartForm
      gameId={id}
      heading={game.title}
      part={part}
      script={script}
      ideas={part || script ? [] : partIdeas(page.script)}
      start={draft.saved ?? part?.title ?? script?.name ?? ''}
      draft={draft}
      onClose={close}
    />
  );
}

type Props = {
  gameId: string;
  heading: string;
  part: ScriptPart | undefined;
  /** The script to rename, or none for one of its parts. */
  script: Script | undefined;
  ideas: string[];
  start: string;
  draft: ReturnType<typeof useDraft<string>>;
  onClose: () => void;
};

/**
 * One box for a name. It adds a part, renames one, or renames the whole script, depending on what it is
 * given.
 */
function PartForm({ gameId, heading, part, script, ideas, start, draft, onClose }: Props) {
  const { scripts } = useJournal();
  const { saving, problem, run, clearProblem } = useSave();
  const cancel = useCancel(draft, onClose);
  const [title, setTitle] = useState(start);
  const change = (next: string) => {
    setTitle(next);
    clearProblem();
    draft.keep(next);
  };
  const save = () =>
    void run(async () => {
      if (script) await scripts.rename(script.id, title);
      else if (part) await scripts.renamePart(part.id, title);
      else await scripts.addPart(gameId, title);
      await draft.clear();
      onClose();
    });
  const why = !title.trim() && 'Give it a name first.';
  return (
    <FormScreen title={heading} onCancel={cancel} save={{ problem, disabled: saving, why, onPress: save }}>
      <Panel main label={script ? 'Rename script' : part ? 'Rename part' : 'New part'}>
        <Field
          label={script ? 'What is this script called?' : 'What is this part called?'}
          placeholder={script ? 'Review, Why the lamps matter' : 'Music, Bosses, My favorite moment'}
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
        <Button label="Save" disabled={saving} why={why} onPress={save} />
      </Panel>
    </FormScreen>
  );
}
