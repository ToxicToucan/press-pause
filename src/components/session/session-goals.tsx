/** The goals of a game, as a box and in a list. */

import { View } from 'react-native';

import { describeCount } from '@/domain/journal/counter';
import { checklistOf, describeChecklist, goalsOf, type Entry } from '@/domain/journal/entry';
import { toWords } from '@/domain/writing/markdown';
import { useEntries, usePlayTime } from '@/state/records';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { useEntryActions } from '@/components/journal/entry-actions';
import { useJustFinished } from '@/components/touch/motion';
import { Panel } from '@/components/page/panel';
import { openGoals } from './session-button';

const progressOf = (goals: Entry[]) => `${goals.filter(({ doneAt }) => doneAt).length} of ${goals.length}`;

/** How far along one is, when it counts something. */
const aboutOf = ({ counter, steps }: Entry) => {
  const list = checklistOf(steps);
  return list ? describeChecklist(list) : counter.count === null ? undefined : describeCount(counter);
};

/** Ticking one finishes the to-do right away. Holding one opens the menu of any to-do. */
function GoalRows({ goals, all }: { goals: Entry[]; all: Entry[] }) {
  const { failed, toggle, hold, menu } = useEntryActions(all);
  return (
    <>
      {menu}
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <View>
        {goals.map((goal) => (
          <CheckRow
            key={goal.id}
            label={toWords(goal.text)}
            about={aboutOf(goal)}
            checked={Boolean(goal.doneAt)}
            isLast={goals.every(({ id, doneAt }) => doneAt || id === goal.id)}
            onPress={() => void toggle(goal)}
            onHold={() => hold(goal)}
          />
        ))}
      </View>
    </>
  );
}

/** The goals at the end of a session, to tick what got done. */
export function SessionGoals({ entries, started }: { entries: Entry[]; started?: string }) {
  const goals = goalsOf(entries, started);
  if (goals.length === 0) return null;
  return (
    <Panel label="Your goals" note={progressOf(goals)}>
      <GoalRows goals={goals} all={entries} />
      {goals.some(({ doneAt }) => !doneAt) && (
        <AppText variant="small">What&apos;s left stays in Goals for next time.</AppText>
      )}
    </Panel>
  );
}

/** What the player wants to do next in a game, high on its page and with or without a session. */
export function GoalsBox({ gameId }: { gameId: string }) {
  const entries = useEntries(gameId);
  const time = usePlayTime(gameId);
  // One that was just ticked stays long enough to be seen.
  const lingering = useJustFinished(entries ?? []);
  if (!entries || !time) return null;
  const current = goalsOf(entries, time.sitting?.startedAt);
  const goals = goalsOf(entries, '').filter(
    ({ id }) => lingering.includes(id) || current.some((one) => one.id === id),
  );
  const add = () => openGoals(gameId);
  return (
    <Panel
      label="Goals"
      note={goals.length > 0 ? progressOf(goals) : undefined}
      menu={[{ label: 'Change goals', onPress: add }]}>
      {goals.length > 0 ? (
        <GoalRows goals={goals} all={entries} />
      ) : (
        <AppText tone="textMuted">What do you want to do next?</AppText>
      )}
      <Button
        label="+ Goal"
        accessibilityLabel="Add a goal"
        accessibilityHint="Write one, or pick from your to-dos"
        kind="quiet"
        small
        onPress={add}
      />
    </Panel>
  );
}
