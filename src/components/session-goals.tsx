import { View } from 'react-native';

import type { Entry } from '@/domain/entry';

import { AppText } from './app-text';
import { CheckRow } from './check-row';
import { useEntryActions } from './entries';
import { Panel } from './panel';

/** The goals of the session that is ending. Ticking one finishes the to-do right away. */
export function SessionGoals({ entries, ids }: { entries: Entry[]; ids: string[] }) {
  const { failed, toggle } = useEntryActions(entries);
  const goals = ids.flatMap((id) => entries.find((entry) => entry.id === id) ?? []);
  if (goals.length === 0) return null;
  const done = goals.filter(({ doneAt }) => doneAt).length;
  return (
    <Panel label="Your goals" note={`${done} of ${goals.length}`}>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <View>
        {goals.map((goal) => (
          <CheckRow
            key={goal.id}
            label={goal.text}
            checked={Boolean(goal.doneAt)}
            onPress={() => void toggle(goal)}
          />
        ))}
      </View>
      {done < goals.length && (
        <AppText variant="small">What&apos;s left stays in your to-dos and is offered next time.</AppText>
      )}
    </Panel>
  );
}
