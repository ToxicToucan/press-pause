/** Picks what to do next in a game. */

import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { goalsOf, sortEntries, type Entry } from '@/domain/journal/entry';
import { goingLabel } from '@/domain/sessions/going';
import { toWords } from '@/domain/writing/markdown';
import type { Goals } from '@/storage/entries';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';

/** To-dos that are ticked, new ones, and what is still in the box. */
export type GoalPlan = Goals & {
  typed: string;
  /** What the goals were when this was begun. */
  known?: string[];
};

/** What was half picked, with the goals that came or went since. Saving would undo those otherwise. */
export function mergeGoalChanges(saved: GoalPlan, now: string[]): GoalPlan {
  const { picked, known = now } = saved;
  const added = now.filter((id) => !known.includes(id) && !picked.includes(id));
  return { ...saved, picked: [...picked.filter((id) => now.includes(id) || !known.includes(id)), ...added] };
}

const shownAtFirst = 6;

type Props = {
  label: string;
  about: string;
  /** Everything written about the game. */
  entries: Entry[];
  /** The to-do they were going to. */
  goingTo: string | null;
  /** What was half picked before. */
  saved: GoalPlan | null;
  onDraft: (plan: GoalPlan) => void;
  /** What the button says. */
  button: string;
  onSave: (goals: Goals) => Promise<void>;
  /** The page around the goals and the button. */
  children: (goals: ReactNode, button: ReactNode) => ReactNode;
};

/** Picks the goals of a game out of its to-dos, and writes new ones. Goals come first, then where they were going. */
export function GoalsForm({
  label,
  about,
  entries,
  goingTo,
  saved,
  onDraft,
  onSave,
  children,
  ...props
}: Props) {
  const { saving, problem, run, clearProblem } = useSave();
  const [before] = useState(() => goalsOf(entries).map(({ id }) => id));
  // A draft from last time is put together with what changed since, or it would undo goals that were set
  // elsewhere.
  const [plan, setPlan] = useState<GoalPlan>(() =>
    saved ? mergeGoalChanges(saved, before) : { picked: before, added: [], typed: '' },
  );
  const [showAll, setShowAll] = useState(false);
  const { picked, added, typed } = plan;
  const rank = ({ id }: Entry) =>
    before.includes(id) ? before.indexOf(id) : before.length + (id === goingTo ? 0 : 1);
  // In the order they had when the page opened, so a tap never moves the row.
  const todos = sortEntries(entries).todos.sort((a, b) => rank(a) - rank(b));

  function change(part: Partial<GoalPlan>) {
    const next = { ...plan, ...part, known: before };
    setPlan(next);
    clearProblem();
    onDraft(next);
  }

  // A goal that is typed but not added yet counts too when the player saves.
  const withTyped = typed.trim() ? [...added, typed.trim()] : added;
  const addTyped = () => change({ added: withTyped, typed: '' });
  const shown = showAll
    ? todos
    : todos.filter(({ id }, index) => index < shownAtFirst || picked.includes(id));
  const goals = (
    <Panel main label={label}>
      <AppText variant="small">{about}</AppText>
      {(added.length > 0 || todos.length > 0) && (
        <View>
          {added.map((text, index) => (
            <CheckRow
              key={`${index}-${text}`}
              label={text}
              checked
              onPress={() => change({ added: added.filter((_, other) => other !== index) })}
            />
          ))}
          {shown.map(({ id, text }) => {
            const checked = picked.includes(id);
            return (
              <CheckRow
                key={id}
                label={toWords(text)}
                about={id === goingTo ? goingLabel : undefined}
                checked={checked}
                onPress={() =>
                  change({ picked: checked ? picked.filter((other) => other !== id) : [...picked, id] })
                }
              />
            );
          })}
        </View>
      )}
      {shown.length < todos.length && (
        <Button
          label={`Show all ${todos.length} to-dos`}
          kind="quiet"
          small
          onPress={() => setShowAll(true)}
        />
      )}
      <Field
        label="New goal"
        placeholder="Find the second lantern"
        autoCorrect
        autoCapitalize="sentences"
        returnKeyType="done"
        submitBehavior="submit"
        value={typed}
        onChangeText={(text) => change({ typed: text })}
        onSubmitEditing={addTyped}
      />
      {typed.trim() !== '' && <Button label="Add another goal" kind="quiet" small onPress={addTyped} />}
    </Panel>
  );
  return children(
    goals,
    <>
      <Problem text={problem} />
      <Button
        label={saving ? 'Saving' : props.button}
        disabled={saving}
        onPress={() => run(() => onSave({ picked, added: withTyped }))}
      />
    </>,
  );
}
