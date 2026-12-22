import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { backTo } from '@/components/world-links';
import { today } from '@/domain/dates';
import { parseDay, parsePercent, parseReview } from '@/domain/game';
import { useDraft } from '@/state/drafts';
import { useGame, useJournal } from '@/state/journal-provider';

type Draft = { story: string; overall: string; review: string; hidesProgress: boolean; finishedOn: string };

export default function RatingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const draft = useDraft<Draft>(`rating/${id}`);
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  if (!game || draft.saved === undefined) return <Screen />;

  const text = (value: number | null) => (value === null ? '' : String(value));
  const start = {
    story: text(game.story),
    overall: text(game.overall),
    review: game.review ?? '',
    hidesProgress: game.hidesProgress,
    finishedOn: game.finishedOn ?? '',
  };
  return (
    <RatingForm
      title={game.title}
      // An older build may have saved a draft with fewer parts.
      start={{ ...start, ...draft.saved }}
      onDraft={draft.keep}
      onCancel={() => {
        void draft.clear();
        close();
      }}
      onSave={async ({ story, overall, review, hidesProgress, finishedOn }) => {
        await games.setStatus(id, {
          story: parsePercent(story),
          overall: parsePercent(overall),
          review: parseReview(review),
          hidesProgress,
          finishedOn: parseDay(finishedOn),
        });
        await draft.clear();
        close();
      }}
    />
  );
}

type Props = {
  title: string;
  start: Draft;
  onDraft: (draft: Draft) => void;
  onCancel: () => void;
  onSave: (draft: Draft) => Promise<void>;
};

function RatingForm({ title, start, onDraft, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  const percent = (name: 'story' | 'overall', label: string) => (
    <Field
      label={label}
      placeholder="Leave empty if you don't know"
      keyboardType="decimal-pad"
      value={draft[name]}
      onChangeText={(value) => change({ [name]: value })}
    />
  );
  return (
    <FormScreen title={title} onCancel={onCancel}>
      <Panel main label="Progress and review">
        {percent('story', 'Story, percent')}
        {percent('overall', 'Overall, percent')}
        <AppText variant="small">You can finish the story and still have plenty left.</AppText>
        <Chips>
          <Chip
            role="checkbox"
            label="Hide how far I am"
            selected={draft.hidesProgress}
            onPress={() => change({ hidesProgress: !draft.hidesProgress })}
          />
        </Chips>
        <Field
          label="Finished on"
          placeholder={today()}
          keyboardType="numbers-and-punctuation"
          value={draft.finishedOn}
          onChangeText={(finishedOn) => change({ finishedOn })}
        />
        {!draft.finishedOn && (
          <Chips>
            <Chip
              role="checkbox"
              label="Finished today"
              selected={false}
              onPress={() => change({ finishedOn: today() })}
            />
          </Chips>
        )}
        <Field
          label="Review"
          autoCorrect
          autoCapitalize="sentences"
          lines={5}
          value={draft.review}
          onChangeText={(review) => change({ review })}
        />
        <Problem text={problem} />
        <Button label="Save" disabled={saving} onPress={() => run(() => onSave(draft))} />
      </Panel>
    </FormScreen>
  );
}
