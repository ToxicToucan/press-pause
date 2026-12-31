/** The goals of a game, on the back of its box. */

import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { goalsOf, withoutHiddenText, type Entry } from '@/domain/journal/entry';
import { toWords } from '@/domain/writing/markdown';
import { useJournal } from '@/state/journal-context';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check-row';
import { useEntryActions } from '@/components/journal/entry-actions';
import { useJustFinished } from '@/components/touch/motion';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';

type Props = {
  gameId: string;
  /** Everything written about the game. */
  entries: Entry[];
  /** The to-do that is shown as where they were going already. */
  besides?: string;
  /** How many other to-dos there is room for. */
  room: number;
  ink: string;
  /** For half a page: smaller words, closer to their box, on as many lines as they need. */
  isNarrow?: boolean;
  /** Another button beside the one that adds a goal. */
  children?: ReactNode;
};

/** On the back of a box: the goals and then other to-dos, to tick, and a way to add a goal. */
export function BackGoals({ gameId, entries, besides, room, ink, isNarrow, children }: Props) {
  const { entries: journal } = useJournal();
  const { failed, toggle, hold, menu } = useEntryActions(entries);
  const { saving, problem, run, clearProblem } = useSave();
  const [typed, setTyped] = useState<string | null>(null);
  const seen = withoutHiddenText(entries);
  // One that was just ticked stays long enough to be seen.
  const lingering = useJustFinished(entries);
  const goals = goalsOf(seen, '').filter(({ id, doneAt }) => !doneAt || lingering.includes(id));
  // Goals come first. What room is left goes to other open to-dos, so the back of the box is never half
  // empty.
  const next = seen
    .filter(
      ({ id, kind, doneAt, goalAt, parentId }) =>
        kind === 'todo' && !doneAt && !goalAt && !parentId && id !== besides,
    )
    .slice(0, Math.max(0, room - goals.length));
  // An empty goal just closes the field again.
  const add = () => {
    const words = typed?.trim();
    if (!words) return setTyped(null);
    return run(async () => {
      await journal.setGoals(gameId, { picked: goalsOf(entries).map(({ id }) => id), added: [words] });
      setTyped(null);
    });
  };
  return (
    <View style={styles.all}>
      {menu}
      {[...goals, ...next].map((todo) => (
        <View key={todo.id} style={styles.line}>
          <View style={isNarrow && styles.close}>
            <Check
              done={Boolean(todo.doneAt)}
              label={toWords(todo.text)}
              onPress={() => void toggle(todo)}
              onHold={() => hold(todo)}
            />
          </View>
          <AppText
            accessible={false}
            variant={isNarrow ? 'small' : undefined}
            numberOfLines={isNarrow ? 4 : 2}
            style={[styles.words, { color: ink }]}>
            {toWords(todo.text)}
          </AppText>
        </View>
      ))}
      {typed === null ? (
        <View style={styles.add}>
          <View style={styles.half}>
            <Button
              label="+ Goal"
              accessibilityLabel="Add a goal"
              kind="quiet"
              small
              onPress={() => setTyped('')}
            />
          </View>
          {children && <View style={styles.half}>{children}</View>}
        </View>
      ) : (
        <Field
          label="New goal"
          placeholder="What do you want to do next?"
          autoFocus
          autoCorrect
          autoCapitalize="sentences"
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          editable={!saving}
          value={typed}
          onChangeText={(text) => {
            clearProblem();
            setTyped(text);
          }}
          onSubmitEditing={() => void add()}
          onBlur={() => !typed.trim() && setTyped(null)}
        />
      )}
      <Problem text={failed ? "That didn't save. Try again." : problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1 },
  // Side by side where both fit on one line, and else under each other.
  add: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  half: { flexGrow: 1, flexBasis: 104 },
  // The room to tap stays, under the words.
  close: { marginRight: -20 },
});
