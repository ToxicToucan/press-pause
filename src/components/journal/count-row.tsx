/** A counter with its plus and minus. */

import { Pressable, StyleSheet, View } from 'react-native';

import { describeCount, fraction, nextReminder } from '@/domain/journal/counter';
import type { Entry } from '@/domain/journal/entry';
import { titleOf } from '@/domain/writing/markdown';
import { space, useStyles, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';

/** The count, with buttons for one more and one less. */
export function CountRow({
  entry,
  onOpen,
  onCount,
}: {
  entry: Entry;
  onOpen: () => void;
  onCount: (n: number) => void;
}) {
  const styles = useStyles(makeStyles);
  const { counter } = entry;
  // A share is only known when there is a number to reach.
  const part = fraction(counter);
  const { step } = counter;
  const next = nextReminder(entry.reminders, counter.count ?? 0);
  return (
    <View style={styles.counter}>
      <View style={styles.countLine}>
        <Button
          label="-"
          kind="quiet"
          disabled={counter.count === 0}
          accessibilityLabel={`Take ${step} from ${titleOf(entry.text)}`}
          onPress={() => onCount(-step)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={describeCount(counter)}
          accessibilityHint="Opens it to type an exact number"
          onPress={onOpen}
          style={styles.count}>
          <AppText variant="control" style={styles.countText}>
            {/* The name is said once when it is also what is counted. */}
            {describeCount(
              counter.unit?.toLowerCase() === entry.text.toLowerCase() ? { ...counter, unit: null } : counter,
            )}
          </AppText>
        </Pressable>
        <Button
          label={step === 1 ? '+' : `+${step}`}
          kind="quiet"
          accessibilityLabel={`Add ${step} to ${titleOf(entry.text)}`}
          onPress={() => onCount(step)}
        />
      </View>
      {part !== null && <ProgressBar fraction={part} />}
      {next && (
        <AppText variant="small">
          {next.text ? `At ${next.at}: ${next.text}` : `Tells you at ${next.at}`}
        </AppText>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    counter: { gap: space.sm, paddingBottom: space.md },
    countLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    count: { flex: 1, minHeight: 46, justifyContent: 'center' },
    countText: { textAlign: 'center' },
  });
