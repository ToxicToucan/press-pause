import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { goalsOf, withoutHiddenText, type Entry } from '@/domain/entry';
import { toWords } from '@/domain/markdown';
import { useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from '../app-text';
import { Button } from '../button';
import { Check } from '../check-row';
import { useEntryActions } from '../entries';
import { useLingering } from '../feel';
import { Field } from '../field';
import { Problem, useSave } from '../form-screen';
import { TabGlyph } from '../tab-box';

type Props = {
  gameId: string;
  /** Everything written about the game. */
  entries: Entry[];
  /** The to-do that is shown as where they were going already. */
  besides?: string;
  /** How many other to-dos there is room for. */
  room: number;
  /** The words and the marks before them. */
  ink: string;
  accent: string;
};

/** On the back of a box: the goals, to tick and to add one, and the to-dos that come after them. */
export function BackGoals({ gameId, entries, besides, room, ink, accent }: Props) {
  const { entries: journal } = useJournal();
  const { failed, toggle, hold, menu } = useEntryActions(entries);
  const { saving, problem, run, clearProblem } = useSave();
  const [typed, setTyped] = useState<string | null>(null);
  const seen = withoutHiddenText(entries);
  // One that was just ticked stays long enough to be seen.
  const lingering = useLingering(entries);
  const goals = goalsOf(seen, '').filter(({ id, doneAt }) => !doneAt || lingering.includes(id));
  const next = seen
    .filter(({ id, kind, doneAt, goalAt, parentId }) => kind === 'todo' && !doneAt && !goalAt && !parentId && id !== besides)
    .slice(0, Math.max(0, room - goals.length));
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
      {goals.map((goal) => (
        <View key={goal.id} style={styles.line}>
          <Check
            done={Boolean(goal.doneAt)}
            label={toWords(goal.text)}
            onPress={() => void toggle(goal)}
            onHold={() => hold(goal)}
          />
          <AppText accessible={false} numberOfLines={2} style={[styles.words, { color: ink }]}>
            {toWords(goal.text)}
          </AppText>
        </View>
      ))}
      {next.map(({ id, text }) => (
        <View key={id} accessible accessibilityLabel={`To-do: ${toWords(text)}`} style={styles.line}>
          <TabGlyph name="select" color={accent} />
          <AppText numberOfLines={1} style={[styles.words, { color: ink }]}>
            {toWords(text)}
          </AppText>
        </View>
      ))}
      {typed === null ? (
        <View style={styles.add}>
          <Button label="+ Goal" accessibilityLabel="Add a goal" kind="quiet" small onPress={() => setTyped('')} />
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
  add: { alignSelf: 'flex-start' },
});
