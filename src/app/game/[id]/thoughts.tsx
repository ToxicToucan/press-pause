/** The form for a thought. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { DayField } from '@/components/writing/day-field';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import { today } from '@/domain/basics/dates';
import { readDay } from '@/domain/basics/day-words';
import { thoughtKinds, type GameThought, type ThoughtDetails, type ThoughtKind } from '@/domain/games/review';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useThoughts } from '@/state/records';
import { space } from '@/theme';

/** What the player thinks of a game right now. Each one is kept next to the others. */
export default function ThoughtsScreen() {
  const { id, thought: thoughtId } = useLocalSearchParams<{
    id: string;
    thought?: string;
  }>();
  const { reviews } = useJournal();
  const game = useGame(id);
  const thoughts = useThoughts(id);
  const draft = useDraft<ThoughtDetails>(`thoughts/${id}/${thoughtId ?? 'new'}`);
  const offerUndo = useUndo();
  const close = () => leaveToGame(id);
  const cancel = useCancel(draft, close);
  if (!game || !thoughts || draft.saved === undefined) return <Screen />;

  const saved = thoughts.find((one) => one.id === thoughtId) ?? null;
  if (thoughtId && !saved) {
    return (
      <FormScreen title={game.title} cancel="Back" onCancel={close}>
        <GoneNotice text="This is no longer here." />
      </FormScreen>
    );
  }
  // What these thoughts most likely are: after the end, somewhere in the middle, or the first ones.
  const guess: ThoughtKind =
    game.playState === 'beaten' || game.finishedOn ? 'later' : thoughts.length > 0 ? 'midway' : 'first';
  const start = saved ?? { kind: guess, text: '', day: today() };
  return (
    <ThoughtForm
      title={game.title}
      saved={saved}
      start={{
        kind: start.kind,
        text: start.text,
        day: start.day,
        ...draft.saved,
      }}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (written) => {
        const input = { ...written, day: readDay(written.day) ?? today() };
        if (saved) await reviews.edit(saved.id, input);
        else await reviews.add(id, input);
        await draft.clear();
        close();
      }}
      onRemove={async (old) => {
        await reviews.remove(old.id);
        await draft.clear();
        offerUndo('Deleted your thoughts', () => reviews.restore(old.id));
        close();
      }}
    />
  );
}

type Props = {
  title: string;
  /** Null for a new one. */
  saved: GameThought | null;
  start: ThoughtDetails;
  onDraft: (draft: ThoughtDetails) => void;
  onCancel: () => void;
  onSave: (draft: ThoughtDetails) => Promise<void>;
  onRemove: (old: GameThought) => Promise<void>;
};

/** The form itself. */
function ThoughtForm({ title, saved, start, onDraft, onCancel, onSave, onRemove }: Props) {
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<ThoughtDetails>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  return (
    <FormScreen
      title={title}
      onCancel={onCancel}
      save={{
        problem,
        disabled: saving,
        why: !draft.text.trim() && 'Write something first.',
        onPress: () => run(() => onSave(draft)),
      }}>
      <Panel main label={saved ? 'Your thoughts' : 'Thoughts so far'}>
        <View style={{ gap: space.xs }}>
          <AppText variant="small">When</AppText>
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(thoughtKinds) as ThoughtKind[]).map((kind) => (
              <Chip
                key={kind}
                role="radio"
                label={thoughtKinds[kind]}
                selected={draft.kind === kind}
                onPress={() => change({ kind })}
              />
            ))}
          </Chips>
        </View>
        <Field
          label="What do you think of it?"
          autoCorrect
          autoCapitalize="sentences"
          lines={5}
          fills
          value={draft.text}
          onChangeText={(text) => change({ text })}
        />
        {saved && <DayField label="Day" value={draft.day} onChange={(day) => change({ day })} />}
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          why={!draft.text.trim() && 'Write something first.'}
          onPress={() => run(() => onSave(draft))}
        />
      </Panel>
      {!saved && (
        <AppText variant="small">Your review and anything you wrote earlier stay as they are.</AppText>
      )}
      {saved && (
        <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(() => onRemove(saved))} />
      )}
    </FormScreen>
  );
}
