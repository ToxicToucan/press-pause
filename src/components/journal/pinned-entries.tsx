import { Pressable, StyleSheet, View } from 'react-native';

import { describeCount, fraction, nextReminder } from '@/domain/journal/counter';
import { type Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { titleOf } from '@/domain/writing/markdown';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useMore } from '@/components/ui/use-more';
import { useEntryActions } from './entry-actions';
import { EntryRow } from './entries';

const pinnedAtFirst = 4;

/** Pinned entries of every game, for the main page, where they open under a heading of their own. */
export function PinnedEntries({ entries, games }: { entries: Entry[]; games: Game[] }) {
  const styles = useStyles(makeStyles);
  const { failed, toggle, toggleStep, orderSteps, count, remove, hold, menu } = useEntryActions(entries);
  const { shown, moreLabel, showMore } = useMore(pinnedAtFirst)(entries);
  return (
    <InsideWindow value={true}>
      <View style={styles.pinned}>
        {menu}
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <View>
          {shown.map((entry, index) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              all={entries}
              first={index === 0}
              gameTitle={games.find(({ id }) => id === entry.gameId)?.title}
              names={[]}
              onToggle={() => toggle(entry)}
              onCount={(amount) => count(entry, amount)}
              onStep={toggleStep}
              onOrder={(order, moved) => void orderSteps(entry, order, moved)}
              onRemoveStep={(step) => void remove(step)}
              onHold={() => hold(entry)}
            />
          ))}
          {moreLabel && (
            <Pressable accessibilityRole="button" onPress={showMore} style={styles.fold}>
              <AppText tone="link">{moreLabel}</AppText>
            </Pressable>
          )}
        </View>
      </View>
    </InsideWindow>
  );
}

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
    pinned: {
      paddingHorizontal: 12,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    counter: { gap: space.sm, paddingBottom: space.md },
    countLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    count: { flex: 1, minHeight: 46, justifyContent: 'center' },
    countText: { textAlign: 'center' },
  });
