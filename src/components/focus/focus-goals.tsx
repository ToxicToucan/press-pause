/** Goals in Focus Mode: the one the player is on, large, and the others under it. */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { describeCount } from '@/domain/journal/counter';
import { checklistOf, describeChecklist, goalsOf, type Entry } from '@/domain/journal/entry';
import { toWords } from '@/domain/writing/markdown';
import { buzz } from '@/state/haptics';
import { useEntries } from '@/state/records';
import { play } from '@/state/sounds';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check-row';
import { Stays } from '@/components/touch/stays';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useEntryActions } from '@/components/journal/entry-actions';
import { openGoals } from '@/components/session/session-button';

import { LargeText } from './large-text';
import { Sleeps, useIsResting } from './rest';

/** The goal each game was on, until the app closes. */
const pickedIn = new Map<string, string>();

/** The open goals of a game, the one the player is on, and what can be done with them. */
export function useFocusGoals(gameId: string) {
  const entries = useEntries(gameId);
  const actions = useEntryActions(entries ?? []);
  const [picked, setPicked] = useState(pickedIn.get(gameId));
  const goals = entries && goalsOf(entries);
  return {
    goals,
    current: goals?.find(({ id }) => id === picked) ?? goals?.[0] ?? null,
    pick: (id: string) => {
      pickedIn.set(gameId, id);
      setPicked(id);
    },
    actions,
  };
}

export type FocusGoals = ReturnType<typeof useFocusGoals>;

/** The one the player is on, in a line, while the Goals tab isn't in view. */
export function GoalLine({ goal, onPress }: { goal: Entry; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  const words = toWords(goal.text);
  return (
    <Sleeps>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Goal: ${words}`}
        accessibilityHint="Opens Goals"
        onPress={onPress}
        style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
        <AppText variant="small" tone="textMuted">
          Goal
        </AppText>
        <AppText numberOfLines={2} style={styles.words}>
          {words}
        </AppText>
      </Pressable>
    </Sleeps>
  );
}

/** What finishes the goal: its steps, its count, or one large button. They stay when the other buttons leave. */
function Finish({ goal, actions }: { goal: Entry; actions: FocusGoals['actions'] }) {
  const { counter, steps } = goal;
  const words = toWords(goal.text);
  const list = checklistOf(steps);
  // A list finishes the goal by itself, unless every step in it is optional.
  const finishesItself = list ? list.fraction < 1 : counter.target !== null;
  return (
    <View style={styles.part}>
      {list && (
        <>
          <AppText variant="small">{describeChecklist(list)}</AppText>
          <ProgressBar fraction={list.fraction} />
        </>
      )}
      {steps.map((step) => (
        <View key={step.id} style={styles.step}>
          <Check
            done={Boolean(step.doneAt)}
            label={`Finished: ${toWords(step.text)}`}
            onPress={() => void actions.toggleStep(step)}
          />
          <LargeText most="usual" tone={step.doneAt ? 'textMuted' : 'text'} style={styles.words}>
            {`${toWords(step.text)}${step.optional ? ' (optional)' : ''}`}
          </LargeText>
        </View>
      ))}
      {counter.count !== null && steps.length === 0 && (
        <View style={styles.count}>
          <Button
            label={`-${counter.step}`}
            tall
            kind="quiet"
            disabled={counter.count === 0}
            accessibilityLabel={`Take ${counter.step} from ${words}`}
            onPress={() => void actions.count(goal, -counter.step)}
          />
          <LargeText most="large" style={styles.number}>
            {describeCount(counter)}
          </LargeText>
          <Button
            label={`+${counter.step}`}
            tall
            accessibilityLabel={`Add ${counter.step} to ${words}`}
            onPress={() => void actions.count(goal, counter.step)}
          />
        </View>
      )}
      {!finishesItself && (
        <Button
          label="Done"
          tall
          kind={counter.count === null ? 'primary' : 'outline'}
          accessibilityLabel={`Done: ${words}`}
          onPress={() => {
            buzz('done');
            play('tick');
            void actions.toggle(goal);
          }}
        />
      )}
    </View>
  );
}

/** The Goals tab. */
export function GoalsPane({ gameId, goals: all }: { gameId: string; goals: FocusGoals }) {
  const themed = useStyles(makeStyles);
  const isResting = useIsResting();
  const { goals, current, pick, actions } = all;
  if (!goals) return null;
  const others = goals.filter(({ id }) => id !== current?.id);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {actions.failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {current ? (
        <View style={themed.current}>
          <LargeText accessibilityRole="header">{toWords(current.text)}</LargeText>
          {current.details && (
            <AppText variant="small" numberOfLines={isResting ? undefined : 4}>
              {toWords(current.details)}
            </AppText>
          )}
          <Stays>
            <Finish key={current.id} goal={current} actions={actions} />
          </Stays>
        </View>
      ) : (
        <LargeText most="usual" tone="onBackgroundMuted">
          What do you want to do next?
        </LargeText>
      )}
      {others.length > 0 && (
        <View>
          <AppText variant="small" tone="onBackgroundMuted">
            After that
          </AppText>
          {others.map((goal) => (
            <Sleeps key={goal.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={toWords(goal.text)}
                accessibilityHint="Makes it the one you are on"
                onPress={() => pick(goal.id)}
                style={({ pressed }) => [themed.other, pressed && themed.pressed]}>
                <LargeText most="usual" tone="onBackground">
                  {toWords(goal.text)}
                </LargeText>
              </Pressable>
            </Sleeps>
          ))}
        </View>
      )}
      {!isResting && (
        <Button
          label="+ Goal"
          kind="quiet"
          accessibilityLabel="Add a goal"
          accessibilityHint="Write one, or pick from your to-dos"
          onPress={() => openGoals(gameId)}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: space.lg, padding: space.md },
  part: { gap: space.sm },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  words: { flex: 1, paddingTop: 10 },
  count: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  number: { flex: 1, textAlign: 'center' },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    line: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
      borderBottomWidth: borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    words: { flex: 1 },
    current: {
      gap: space.md,
      padding: space.md,
      borderWidth,
      borderColor: colors.mainLine,
      backgroundColor: colors.surface,
    },
    other: {
      minHeight: 48,
      justifyContent: 'center',
      paddingVertical: space.sm,
      borderBottomWidth: 1,
      borderColor: colors.panelLine,
    },
    pressed: { opacity: 0.6 },
  });
