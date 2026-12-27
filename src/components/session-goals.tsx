import { Pressable, StyleSheet, View } from 'react-native';

import type { Entry } from '@/domain/entry';
import { toWords } from '@/domain/markdown';
import { usePlayTime } from '@/state/journal-provider';

import { AppText } from './app-text';
import { CheckRow } from './check-row';
import { useEntryActions } from './entries';
import { Panel } from './panel';
import { startSession } from './session-button';

type Props = { entries: Entry[]; ids: string[] };

const goalsOf = ({ entries, ids }: Props) =>
  ids.flatMap((id) => entries.find((entry) => entry.id === id) ?? []);

const progressOf = (goals: Entry[]) => `${goals.filter(({ doneAt }) => doneAt).length} of ${goals.length}`;

/** Ticking one finishes the to-do right away. */
function GoalRows({ goals, all }: { goals: Entry[]; all: Entry[] }) {
  const { failed, toggle } = useEntryActions(all);
  return (
    <>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <View>
        {goals.map((goal) => (
          <CheckRow
            key={goal.id}
            label={toWords(goal.text)}
            checked={Boolean(goal.doneAt)}
            isLast={goals.every(({ id, doneAt }) => doneAt || id === goal.id)}
            onPress={() => void toggle(goal)}
          />
        ))}
      </View>
    </>
  );
}

/** The goals of the open session in a window of their own. */
export function SessionGoals({ entries, ids }: Props) {
  const goals = goalsOf({ entries, ids });
  if (goals.length === 0) return null;
  return (
    <Panel label="Your goals" note={progressOf(goals)}>
      <GoalRows goals={goals} all={entries} />
      {goals.some(({ doneAt }) => !doneAt) && (
        <AppText variant="small">What&apos;s left stays in your to-dos and is offered next time.</AppText>
      )}
    </Panel>
  );
}

/** The goals of the open session, at the top of the journal. Shows nothing without a session. */
export function JournalGoals({ gameId, entries }: { gameId: string; entries: Entry[] }) {
  const sitting = usePlayTime(gameId)?.sitting;
  if (!sitting) return null;
  const goals = goalsOf({ entries, ids: sitting.goalIds });
  return (
    <View>
      <View style={styles.top}>
        <AppText variant="small" accessibilityRole="header">
          {goals.length > 0 ? `Goals for this session, ${progressOf(goals)}` : 'Goals for this session'}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a goal for this session"
          onPress={() => startSession(gameId)}
          style={styles.add}>
          <AppText tone="link">+ Goal</AppText>
        </Pressable>
      </View>
      {goals.length > 0 && <GoalRows goals={goals} all={entries} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  add: { minHeight: 44, justifyContent: 'center' },
});
