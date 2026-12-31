/** Steps and counting, for a to-do. */

import { getStringAsync } from 'expo-clipboard';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Entry } from '@/domain/journal/entry';
import { placeId as placeLine } from '@/domain/basics/boxes';
import { moveBy } from '@/domain/games/library';
import { titleOf } from '@/domain/writing/markdown';
import { stepsFrom } from '@/domain/journal/step-list';
import { buzz } from '@/state/haptics';
import { space, useTheme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { Menu } from '@/components/ui/menu';
import { ArrangeSlot } from '@/components/touch/arrange';
import { HoldContext } from '@/components/page/box-context';
import { useReorderLines } from '@/components/page/page-scroll';
import { buttonRow } from '@/components/session/session-button';
import { Glyph, WriteChoice } from './write-choice';
import { blankStep, type EntryDraft } from './entry-draft';

type GoalProps = {
  draft: EntryDraft;
  entry?: Entry;
  change: (part: Partial<EntryDraft>) => void;
};

/** What a to-do can have besides its words: steps or a count, and nothing when neither is picked. */
export function GoalFields({ draft, change, entry }: GoalProps) {
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        {!entry?.parentId && (
          <WriteChoice
            icon="steps"
            label="Add steps"
            about="Do it in parts"
            selected={draft.hasSteps}
            onPress={() =>
              change({
                hasSteps: !draft.hasSteps,
                counts: false,
                steps: draft.steps.length > 0 ? draft.steps : [blankStep],
              })
            }
          />
        )}
        <WriteChoice
          icon="count"
          label="Count"
          about="Like 12 of 50"
          selected={draft.counts}
          onPress={() => change({ counts: !draft.counts, hasSteps: false })}
        />
      </View>
      {draft.counts && <CounterFields draft={draft} change={change} entry={entry} />}
      {draft.hasSteps && <StepFields draft={draft} change={change} />}
    </>
  );
}

/** The list with one item changed, or taken out. */
export const replaceAt = <T,>(list: T[], index: number, item: T | null) =>
  list.flatMap((old, i) => (i !== index ? [old] : item ? [item] : []));

/** The steps of a to-do. Holding one anywhere but in its text lets it be dragged. */
function StepFields({ draft, change }: GoalProps) {
  const { colors } = useTheme();
  const { steps } = draft;
  // A step has no ID until it is saved, and dragging needs to know which is which.
  const [keys, setKeys] = useState(() => steps.map((_, index) => `${index}`));
  const added = useRef(steps.length);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const stepOf = (key: string) => steps[keys.indexOf(key)];
  const arrange = (next: string[]) => {
    if (next.join() === keys.join()) return false;
    setPasted(null);
    setKeys(next);
    change({ steps: next.map(stepOf) });
    return true;
  };
  /** The last one taken out, until something else happens to it. The messages with Undo are under this page. */
  const [gone, setGone] = useState<{ key: string; index: number; step: (typeof steps)[number] } | null>(null);
  /** What came from the clipboard last, and how it was before, because taking out many by hand is slow. */
  const [pasted, setPasted] = useState<{ count: number; keys: string[]; steps: typeof steps } | null>(null);
  const paste = async () => {
    const found = stepsFrom(await getStringAsync().catch(() => ''));
    setGone(null);
    setPasted({ count: found.length, keys, steps });
    if (found.length === 0) return;
    const written = keys.filter((_, index) => steps[index].text.trim());
    setKeys([...written, ...found.map(() => `${added.current++}`)]);
    change({ steps: [...steps.filter(({ text }) => text.trim()), ...found] });
  };
  const takeOut = (key: string) => {
    const index = keys.indexOf(key);
    setPasted(null);
    // An empty line is nothing to miss.
    setGone(steps[index].text.trim() ? { key, index, step: steps[index] } : null);
    setKeys(keys.filter((other) => other !== key));
    change({ steps: replaceAt(steps, index, null) });
  };
  const bringBack = ({ key, index, step }: NonNullable<typeof gone>) => {
    setGone(null);
    setKeys([...keys.slice(0, index), key, ...keys.slice(index)]);
    change({ steps: [...steps.slice(0, index), step, ...steps.slice(index)] });
  };
  const arranger = useReorderLines(
    keys.join(),
    (key, spot) => arrange(placeLine(keys, key, spot)),
    (key) => ({ label: 'Delete', onDrop: () => takeOut(key) }),
  );
  const add = () => {
    setPasted(null);
    setKeys([...keys, `${added.current++}`]);
    change({ steps: [...steps, blankStep] });
  };
  const edit = (key: string, step: (typeof steps)[number]) => {
    // Undo would take this change back with it.
    setPasted(null);
    change({ steps: replaceAt(steps, keys.indexOf(key), step) });
  };
  const held = menuFor === null ? undefined : stepOf(menuFor);
  return (
    <>
      <View>
        {keys.map((key, index) => {
          const step = steps[index];
          const lift = () => {
            buzz('hold');
            arranger.lift(key, () => setMenuFor(key));
          };
          return (
            <ArrangeSlot key={key} id={key} arranger={arranger}>
              <HoldContext value={lift}>
                <Pressable
                  accessible={false}
                  onLongPress={lift}
                  style={[styles.step, arranger.heldId === key && { backgroundColor: colors.surface }]}>
                  <Glyph name="grip" color={colors.textMuted} />
                  <View style={styles.number}>
                    <Field
                      label={`Step ${index + 1}`}
                      hideLabel
                      placeholder={`Step ${index + 1}`}
                      autoCorrect
                      autoCapitalize="sentences"
                      autoFocus={index > 0 && index === steps.length - 1 && !step.text}
                      submitBehavior="submit"
                      returnKeyType="next"
                      onSubmitEditing={() => index === steps.length - 1 && step.text.trim() && add()}
                      value={step.text}
                      onChangeText={(text) => edit(key, { ...step, text })}
                    />
                    {step.optional && <AppText variant="small">Optional</AppText>}
                  </View>
                  <Button
                    label="..."
                    kind="quiet"
                    accessibilityLabel={`More for step ${index + 1}`}
                    onPress={() => setMenuFor(key)}
                  />
                </Pressable>
              </HoldContext>
            </ArrangeSlot>
          );
        })}
      </View>
      {gone && (
        <View style={styles.gone}>
          <AppText variant="small" numberOfLines={2} style={styles.number}>
            {`Deleted “${titleOf(gone.step.text)}”`}
          </AppText>
          <Button
            label="Undo"
            kind="quiet"
            small
            accessibilityLabel="Undo deleting the step"
            onPress={() => bringBack(gone)}
          />
        </View>
      )}
      {pasted && (
        <View style={styles.gone}>
          <AppText variant="small" accessibilityLiveRegion="polite" style={styles.number}>
            {pasted.count === 0
              ? 'Nothing to paste. Copy a list first, with each step on a line of its own.'
              : `Added ${pasted.count} ${pasted.count === 1 ? 'step' : 'steps'}`}
          </AppText>
          {pasted.count > 0 && (
            <Button
              label="Undo"
              kind="quiet"
              small
              accessibilityLabel="Undo pasting the list"
              onPress={() => {
                setKeys(pasted.keys);
                change({ steps: pasted.steps });
                setPasted(null);
              }}
            />
          )}
        </View>
      )}
      <View style={buttonRow}>
        <View style={styles.number}>
          <Button label="+ Step" kind="quiet" small onPress={add} />
        </View>
        <View style={styles.number}>
          <Button
            label="Paste a list"
            accessibilityHint="Makes a step of each line you copied"
            kind="quiet"
            small
            onPress={() => void paste()}
          />
        </View>
      </View>
      {steps.length > 1 && <AppText variant="small">Hold a step and drag it to move it.</AppText>}
      {showMore ? (
        <Chips>
          <Chip
            role="checkbox"
            label="Tick it off after the last step"
            selected={draft.autoFinish}
            onPress={() => change({ autoFinish: !draft.autoFinish })}
          />
        </Chips>
      ) : (
        <MoreLink label="More for steps" onPress={() => setShowMore(true)} />
      )}
      {held && menuFor !== null && (
        <Menu
          title={`Step ${keys.indexOf(menuFor) + 1}`}
          onClose={() => setMenuFor(null)}
          items={[
            {
              label: held.optional ? 'Not optional' : 'Optional',
              onPress: () => edit(menuFor, { ...held, optional: !held.optional }),
            },
            ...(keys.indexOf(menuFor) > 0
              ? [{ label: 'Move up', onPress: () => arrange(moveBy(keys, menuFor, -1)) }]
              : []),
            ...(keys.indexOf(menuFor) < keys.length - 1
              ? [{ label: 'Move down', onPress: () => arrange(moveBy(keys, menuFor, 1)) }]
              : []),
            {
              label: 'Delete step',
              onPress: () => takeOut(menuFor),
            },
          ]}
        />
      )}
    </>
  );
}

/** What most to-dos never need waits behind one line. */
function MoreLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingVertical: space.xs }}>
      <AppText tone="link">{label}</AppText>
    </Pressable>
  );
}

/** A to-do that comes by itself at a number. One empty line is there from the start. */
function AtNumberFields({ draft, change, entry }: GoalProps) {
  // There is always one empty row to type in.
  const reminders = draft.reminders.length > 0 ? draft.reminders : [{ id: null, at: '', text: '' }];
  const wasReached = (id: string | null) => entry?.reminders.find((old) => old.id === id)?.reachedAt;
  return (
    <>
      {reminders.map((reminder, index) => (
        <View key={index} style={{ gap: space.sm }}>
          <View style={[styles.line, { alignItems: 'center' }]}>
            <AppText>When I reach</AppText>
            <View style={styles.at}>
              <Field
                label="When I reach"
                hideLabel
                placeholder="20"
                keyboardType="number-pad"
                value={reminder.at}
                onChangeText={(at) => change({ reminders: replaceAt(reminders, index, { ...reminder, at }) })}
              />
            </View>
          </View>
          <Field
            label="add this to-do"
            placeholder="Return to Spider Faces"
            autoCorrect
            autoCapitalize="sentences"
            value={reminder.text}
            onChangeText={(text) => change({ reminders: replaceAt(reminders, index, { ...reminder, text }) })}
          />
          {wasReached(reminder.id) && (
            <Chips>
              <Chip
                role="checkbox"
                label="Already added. Add it again next time"
                selected={Boolean(reminder.again)}
                onPress={() =>
                  change({ reminders: replaceAt(reminders, index, { ...reminder, again: !reminder.again }) })
                }
              />
            </Chips>
          )}
        </View>
      ))}
      {reminders.some(({ at }) => at.trim()) && (
        <Button
          label="+ Another number"
          kind="quiet"
          small
          onPress={() => change({ reminders: [...reminders, { id: null, at: '', text: '' }] })}
        />
      )}
    </>
  );
}

/** What to count, how many there are, and a reminder on the way. */
function CounterFields({ draft, change, entry }: GoalProps) {
  // Going past the goal is fine, and is said in case it was a slip.
  const [count, target] = [draft.count, draft.target].map((text) => Number(text.trim() || 0));
  const isPast = target > 0 && count > target;
  const [showMore, setShowMore] = useState(
    draft.reminders.length > 0 || (draft.step !== '' && draft.step !== '1'),
  );
  return (
    <>
      <Field
        label="Count what?"
        placeholder="Gold spiders"
        value={draft.unit}
        onChangeText={(unit) => change({ unit })}
      />
      <View style={styles.numbers}>
        <View style={styles.number}>
          <Field
            label="So far"
            placeholder="0"
            keyboardType="number-pad"
            value={draft.count}
            onChangeText={(text) => change({ count: text })}
          />
        </View>
        <View style={styles.number}>
          <Field
            label="Out of"
            placeholder="Not sure"
            keyboardType="number-pad"
            value={draft.target}
            onChangeText={(text) => change({ target: text })}
          />
        </View>
      </View>
      {isPast && (
        <AppText variant="small">You have more than the total. Both numbers are kept as they are.</AppText>
      )}
      {showMore ? (
        <>
          <AtNumberFields draft={draft} change={change} entry={entry} />
          <Field
            label="Each tap on + adds"
            placeholder="1"
            keyboardType="number-pad"
            value={draft.step}
            onChangeText={(text) => change({ step: text })}
          />
          <Chips>
            <Chip
              role="checkbox"
              label="Tick it off at the total"
              selected={draft.autoFinish}
              onPress={() => change({ autoFinish: !draft.autoFinish })}
            />
          </Chips>
        </>
      ) : (
        <MoreLink label="More for counting" onPress={() => setShowMore(true)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  number: { flex: 1 },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  at: { width: 104 },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  gone: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
