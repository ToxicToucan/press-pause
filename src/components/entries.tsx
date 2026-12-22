import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeCount, fraction } from '@/domain/counter';
import { describeDay } from '@/domain/dates';
import { discoveryTypes, openRelatives, sortEntries, type Entry, type EntryKind } from '@/domain/entry';
import type { Person } from '@/domain/person';
import { useJournal } from '@/state/journal-provider';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { ProgressBar } from './progress-bar';
import { useUndo } from './undo';

export type WriteParams = {
  id: string;
  kind?: EntryKind;
  entry?: string;
  source?: string;
  /** Someone or somewhere the new entry belongs with. */
  person?: string;
  place?: string;
};

/** Opens the page for a new entry, or for an old one when `entry` is set. */
export const writeEntry = (params: WriteParams) => router.push({ pathname: '/game/[id]/write', params });

const shownAtFirst = 6;

const shorten = (text: string) => {
  const letters = Array.from(text.replace(/\s+/g, ' '));
  return letters.length > 40 ? `${letters.slice(0, 40).join('').trim()}…` : letters.join('');
};

type EntriesProps = {
  /** The ones to show. */
  entries: Entry[];
  /** Every entry of the game, to name what these are linked to. */
  all: Entry[];
  people: Person[];
};

/** Entries by kind, with everything that can be done to them in place. */
export function Entries({ entries, all, people }: EntriesProps) {
  const styles = useStyles(makeStyles);
  const { entries: journal } = useJournal();
  const offerUndo = useUndo();
  const [showFinished, setShowFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const { todos, discoveries, notes, finished } = sortEntries(entries);

  async function attempt(action: () => Promise<void>) {
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    }
  }

  const toggle = (entry: Entry) =>
    attempt(async () => {
      const done = !entry.doneAt;
      await journal.setDone(entry.id, done);
      const verb = !done ? 'Reopened' : entry.kind === 'discovery' ? 'Resolved' : 'Finished';
      // Finishing one never finishes the other, so say what is still open.
      const [related] = done ? openRelatives(entry, all) : [];
      offerUndo(
        `${verb} “${shorten(entry.text)}”${related ? `. “${shorten(related.text)}” is still open` : ''}`,
        () => journal.putBack(entry.id, entry),
      );
    });

  const count = (entry: Entry, amount: number) =>
    attempt(async () => {
      const { before, after } = await journal.addToCount(entry.id, amount);
      // The opposite button undoes a plain count, so only finishing gets a message.
      if (Boolean(before.doneAt) === Boolean(after.doneAt)) return;
      offerUndo(`${after.doneAt ? 'Finished' : 'Reopened'} “${shorten(entry.text)}”`, () =>
        journal.putBack(entry.id, before),
      );
    });

  const section = (label: string, list: Entry[]) =>
    list.length > 0 && (
      <Section
        key={label}
        label={label}
        entries={list}
        all={all}
        people={people}
        onToggle={toggle}
        onCount={count}
      />
    );

  return (
    <>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {section('To do', todos)}
      {section('Discoveries', discoveries)}
      {section('Notes', notes)}
      {finished.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showFinished }}
          onPress={() => setShowFinished(!showFinished)}
          style={styles.fold}>
          <AppText tone="link">
            {showFinished ? 'Hide finished' : `Show finished (${finished.length})`}
          </AppText>
        </Pressable>
      )}
      {showFinished && section('Finished', finished)}
    </>
  );
}

type SectionProps = EntriesProps & {
  label: string;
  onToggle: (entry: Entry) => void;
  onCount: (entry: Entry, amount: number) => void;
};

function Section({ label, entries, all, people, onToggle, onCount }: SectionProps) {
  const styles = useStyles(makeStyles);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? entries : entries.slice(0, shownAtFirst);
  return (
    <View>
      <AppText variant="small" accessibilityRole="header">
        {label}
      </AppText>
      {shown.map((entry, index) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          first={index === 0}
          source={all.find(({ id }) => id === entry.sourceId)}
          names={people.filter(({ id }) => entry.personIds.includes(id)).map(({ name }) => name)}
          onToggle={() => onToggle(entry)}
          onCount={(amount) => onCount(entry, amount)}
        />
      ))}
      {shown.length < entries.length && (
        <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={styles.fold}>
          <AppText tone="link">{`Show all ${entries.length}`}</AppText>
        </Pressable>
      )}
    </View>
  );
}

type RowProps = {
  entry: Entry;
  first: boolean;
  source?: Entry;
  names: string[];
  onToggle: () => void;
  onCount: (amount: number) => void;
};

function EntryRow({ entry, first, source, names, onToggle, onCount }: RowProps) {
  const styles = useStyles(makeStyles);
  const done = Boolean(entry.doneAt);
  const about = [
    entry.pinned && 'Pinned',
    entry.needsReturn && 'Go back',
    entry.discoveryType && discoveryTypes[entry.discoveryType],
    ...names,
    entry.place,
    source && `From “${shorten(source.text)}”`,
    describeDay(entry.createdAt),
  ]
    .filter(Boolean)
    .join(' · ');
  const open = () => writeEntry({ id: entry.gameId, entry: entry.id });
  return (
    <View style={[styles.row, first && styles.first]}>
      {entry.kind !== 'note' && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          aria-checked={done}
          accessibilityLabel={`${entry.kind === 'discovery' ? 'Resolved' : 'Finished'}: ${entry.text}`}
          onPress={onToggle}
          style={styles.checkArea}>
          <View style={styles.check}>{done && <View style={styles.checked} />}</View>
        </Pressable>
      )}
      <View style={styles.entry}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${entry.text}. ${about}`}
          accessibilityHint="Opens it to edit"
          onPress={open}
          style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
          <AppText numberOfLines={4} tone={done ? 'textMuted' : 'text'} style={done && styles.done}>
            {entry.text}
          </AppText>
          {entry.details && (
            <AppText variant="small" numberOfLines={2}>
              {entry.details}
            </AppText>
          )}
          <AppText variant="small">{about}</AppText>
        </Pressable>
        {entry.counter.count !== null && <CountRow entry={entry} onOpen={open} onCount={onCount} />}
      </View>
    </View>
  );
}

function CountRow({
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
  return (
    <View style={styles.counter}>
      <View style={styles.countLine}>
        <Button
          label="-"
          kind="quiet"
          disabled={counter.count === 0}
          accessibilityLabel={`Take ${step} from ${entry.text}`}
          onPress={() => onCount(-step)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={describeCount(counter)}
          accessibilityHint="Opens it to type an exact number"
          onPress={onOpen}
          style={styles.count}>
          <AppText variant="control" style={styles.countText}>
            {describeCount(counter)}
          </AppText>
        </Pressable>
        <Button
          label={step === 1 ? '+' : `+${step}`}
          kind="quiet"
          accessibilityLabel={`Add ${step} to ${entry.text}`}
          onPress={() => onCount(step)}
        />
      </View>
      {part !== null && <ProgressBar fraction={part} />}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    row: { flexDirection: 'row', borderTopWidth: 1, borderColor: colors.line },
    first: { borderTopWidth: 0 },
    checkArea: { width: 40, minHeight: 48, paddingTop: 11 },
    check: {
      width: 24,
      height: 24,
      padding: 4,
      borderWidth,
      borderColor: colors.text,
      backgroundColor: colors.box,
    },
    checked: { flex: 1, backgroundColor: colors.text },
    entry: { flex: 1 },
    words: { minHeight: 48, justifyContent: 'center', paddingVertical: space.sm },
    done: { textDecorationLine: 'line-through' },
    counter: { gap: space.sm, paddingBottom: space.md },
    countLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    count: { flex: 1, minHeight: 46, justifyContent: 'center' },
    countText: { textAlign: 'center' },
    pressed: { opacity: 0.6 },
  });
