import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import { discoveryTypes, openRelatives, sortEntries, type Entry, type EntryKind } from '@/domain/entry';
import type { Game } from '@/domain/game';
import { useEntries, useJournal } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Panel } from './panel';
import { useUndo } from './undo';

type WriteParams = { id: string; kind?: EntryKind; entry?: string; source?: string };

/** Opens the page for a new entry, or for an old one when `entry` is set. */
export const writeEntry = (params: WriteParams) => router.push({ pathname: '/game/[id]/write', params });

const shownAtFirst = 6;

const shorten = (text: string) => {
  const letters = Array.from(text.replace(/\s+/g, ' '));
  return letters.length > 40 ? `${letters.slice(0, 40).join('').trim()}…` : letters.join('');
};

/** Everything written about a game, and the buttons that add to it. */
export function EntryList({ game }: { game: Game }) {
  const styles = useStyles(makeStyles);
  const { entries: journal } = useJournal();
  const entries = useEntries(game.id);
  const offerUndo = useUndo();
  const [showFinished, setShowFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!entries) return null;

  const { todos, discoveries, notes, finished } = sortEntries(entries);

  async function toggle(entry: Entry) {
    const done = !entry.doneAt;
    setFailed(false);
    try {
      await journal.setDone(entry.id, done);
    } catch {
      setFailed(true);
      return;
    }
    const verb = !done ? 'Reopened' : entry.kind === 'discovery' ? 'Resolved' : 'Finished';
    // Finishing one never finishes the other, so say what is still open.
    const [related] = done ? openRelatives(entry, entries ?? []) : [];
    offerUndo(
      `${verb} “${shorten(entry.text)}”${related ? `. “${shorten(related.text)}” is still open` : ''}`,
      () => journal.setDone(entry.id, !done),
    );
  }

  const section = (label: string, list: Entry[]) =>
    list.length > 0 && <Section key={label} label={label} entries={list} all={entries} onToggle={toggle} />;

  return (
    <Panel main label="Journal" note={entries.length > 0 ? String(entries.length) : undefined}>
      <View style={styles.actions}>
        {(
          [
            ['discovery', '+ Discovery'],
            ['todo', '+ To-do'],
            ['note', '+ Note'],
          ] as const
        ).map(([kind, label]) => (
          <View key={kind} style={styles.action}>
            <Button label={label} kind="quiet" small onPress={() => writeEntry({ id: game.id, kind })} />
          </View>
        ))}
      </View>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {entries.length === 0 && (
        <AppText tone="textMuted">
          Nothing written yet. Save a door to come back to, something to do next, or whatever you want to
          remember.
        </AppText>
      )}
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
    </Panel>
  );
}

type SectionProps = {
  label: string;
  entries: Entry[];
  all: Entry[];
  onToggle: (entry: Entry) => void;
};

function Section({ label, entries, all, onToggle }: SectionProps) {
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
          onToggle={() => onToggle(entry)}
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

type RowProps = { entry: Entry; source?: Entry; first: boolean; onToggle: () => void };

function EntryRow({ entry, source, first, onToggle }: RowProps) {
  const styles = useStyles(makeStyles);
  const done = Boolean(entry.doneAt);
  const about = [
    entry.pinned && 'Pinned',
    entry.needsReturn && 'Go back',
    entry.discoveryType && discoveryTypes[entry.discoveryType],
    entry.place,
    source && `From “${shorten(source.text)}”`,
    describeDay(entry.createdAt),
  ]
    .filter(Boolean)
    .join(' · ');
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${entry.text}. ${about}`}
        accessibilityHint="Opens it to edit"
        onPress={() => writeEntry({ id: entry.gameId, entry: entry.id })}
        style={({ pressed }) => [styles.entry, pressed && styles.pressed]}>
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
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    action: { flexGrow: 1 },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    row: { flexDirection: 'row', borderTopWidth: 1, borderColor: colors.line },
    first: { borderTopWidth: 0 },
    checkArea: { width: 40, minHeight: 48, paddingTop: 11 },
    check: {
      width: 24,
      height: 24,
      padding: 4,
      borderWidth: 2,
      borderColor: colors.text,
      backgroundColor: colors.box,
    },
    checked: { flex: 1, backgroundColor: colors.text },
    entry: { flex: 1, minHeight: 48, justifyContent: 'center', paddingVertical: space.sm },
    done: { textDecorationLine: 'line-through' },
    pressed: { opacity: 0.6 },
  });
