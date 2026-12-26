import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Gone } from '@/components/missing-game';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo } from '@/components/world-links';
import { today } from '@/domain/dates';
import { parseDay } from '@/domain/game';
import { thoughtKinds, type GameThought, type ThoughtDetails, type ThoughtKind } from '@/domain/review';
import { useDraft } from '@/state/drafts';
import { useGame, useJournal, useThoughts } from '@/state/journal-provider';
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
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  if (!game || !thoughts || draft.saved === undefined) return <Screen />;

  const saved = thoughts.find((one) => one.id === thoughtId) ?? null;
  if (thoughtId && !saved) {
    return (
      <FormScreen title={game.title} cancel="Back" onCancel={close}>
        <Gone text="This is no longer here." />
      </FormScreen>
    );
  }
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
      onCancel={() => {
        void draft.clear();
        close();
      }}
      onSave={async (written) => {
        const input = { ...written, day: parseDay(written.day) ?? today() };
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
      save={{ problem, disabled: saving || !draft.text.trim(), onPress: () => run(() => onSave(draft)) }}>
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
        {saved && (
          <Field
            label="Day"
            placeholder={today()}
            keyboardType="numbers-and-punctuation"
            value={draft.day}
            onChangeText={(day) => change({ day })}
          />
        )}
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving || !draft.text.trim()}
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
