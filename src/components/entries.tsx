import { setStringAsync } from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { describeClue, stages, usedFor, whatItNeeds } from '@/domain/clues';
import { describeCount, fraction, nextReminder } from '@/domain/counter';
import { describeDay } from '@/domain/dates';
import {
  checklistOf,
  describeChecklist,
  discoveryTypes,
  entryKinds,
  isFrom,
  openRelatives,
  sortEntries,
  type Entry,
  type EntryKind,
  type Step,
} from '@/domain/entry';
import { filingsFor, groupOf, isFact, type Filing, type FindGroup } from '@/domain/finds';
import type { Game } from '@/domain/game';
import type { Person } from '@/domain/person';
import { buzz } from '@/state/feel';
import { useJournal, useOwnTabs } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';
import { Button } from './button';
import { CheckBox } from './check-row';
import { useEarly, useHeld, useLingering } from './feel';
import { Menu } from './menu';
import { ProgressBar } from './progress-bar';
import { useUndo } from './undo';
import { useMore } from './use-more';
import { Glyph } from './write-choice';

export type WriteParams = {
  id: string;
  kind?: EntryKind;
  entry?: string;
  source?: string;
  /** Someone or somewhere the new entry belongs with. */
  person?: string;
  place?: string;
  /** What a new to-do starts out as. */
  shape?: 'checklist' | 'counter';
  /** The section a new discovery starts in. */
  find?: FindGroup;
  /** The player's own tab it starts in. */
  tab?: string;
};

/** Opens the page for a new entry, or for an old one when `entry` is set. */
export const writeEntry = (params: WriteParams) => router.push({ pathname: '/game/[id]/write', params });

const shownAtFirst = 6;
const cluesShown = 3;

const shorten = (text: string, most = 40) => {
  const letters = Array.from(text.replace(/\s+/g, ' '));
  return letters.length > most ? `${letters.slice(0, most).join('').trim()}…` : letters.join('');
};

/** What went past its reminder in this change, in one sentence. */
export function describeReached(before: Pick<Entry, 'reminders'>, after: Entry): string | null {
  const reached = after.reminders.filter(
    ({ id, reachedAt }) => reachedAt && before.reminders.some((old) => old.id === id && !old.reachedAt),
  );
  if (reached.length === 0) return null;
  const todos = reached.flatMap(({ text }) => (text ? [`“${shorten(text)}”`] : []));
  const at = reached.map((reminder) => reminder.at).join(' and ');
  return `You reached ${at}${todos.length > 0 ? `. Added ${todos.join(' and ')} to your to-dos` : ''}`;
}

export function doneWord({ kind, discoveryType }: Entry): string {
  if (kind !== 'discovery') return 'Finished';
  return discoveryType === 'puzzle' || discoveryType === 'mystery' ? 'Solved' : 'Resolved';
}

/** Everything that can be done to an entry without opening it. `isWhole` is false when `all` isn't the whole game. */
export function useEntryActions(all: Entry[], isWhole = true) {
  const { entries: journal } = useJournal();
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);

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
      const verb = done ? doneWord(entry) : 'Reopened';
      // Finishing one never finishes the other, so say what is still open.
      const [related] = done ? openRelatives(entry, all) : [];
      offerUndo(
        // Two names have to fit in the bar.
        `${verb} “${shorten(entry.text, related ? 24 : 40)}”${related ? `. “${shorten(related.text, 24)}” is still open` : ''}`,
        () => journal.putBack(entry.id, entry),
      );
    });

  const count = (entry: Entry, amount: number) =>
    attempt(async () => {
      buzz('pick');
      const { before, after } = await journal.addToCount(entry.id, amount);
      const moved = Boolean(before.doneAt) !== Boolean(after.doneAt);
      if (after.doneAt && moved) buzz('done');
      const messages = [
        moved && `${after.doneAt ? 'Finished' : 'Reopened'} “${shorten(entry.text)}”`,
        describeReached(before, after),
      ].filter(Boolean);
      // The opposite button undoes a plain count, so only these get a message.
      if (messages.length > 0) offerUndo(messages.join('. '), () => journal.putBack(entry.id, before));
    });

  const toggleStep = ({ id, text, doneAt }: Step) =>
    attempt(async () => {
      await journal.setDone(id, !doneAt);
      offerUndo(`${doneAt ? 'Reopened' : 'Finished'} “${shorten(text)}”`, async () => {
        await journal.setDone(id, Boolean(doneAt));
      });
    });

  const [held, setHeld] = useState<Entry | null>(null);
  /** The menu shows where it can go instead of what can be done. */
  const [isMoving, setIsMoving] = useState(false);
  const ownTabs = useOwnTabs(held?.gameId ?? '');
  const filings = held
    ? filingsFor(held, ownTabs ?? [], (id) => !isWhole || all.some((other) => isFrom(other, id)))
    : [];
  const file = ({ id, text, kind, discoveryType, tabId }: Entry, label: string, filing: Filing) =>
    attempt(async () => {
      await journal.file(id, filing);
      offerUndo(`Moved “${shorten(text, 24)}” to ${label}`, () =>
        journal.file(id, { kind, discoveryType, tabId }),
      );
    });
  const menu = held && (
    <Menu
      title={isMoving ? 'Move to' : entryKinds[held.kind]}
      onClose={() => {
        setHeld(null);
        setIsMoving(false);
      }}
      items={
        isMoving
          ? filings.map(({ label, filing }) => ({
              label,
              onPress: () => void file(held, label, filing),
            }))
          : [
              {
                label: held.pinned ? 'Unpin' : 'Pin to top',
                onPress: () =>
                  void attempt(async () => {
                    const { id, pinned, text } = held;
                    await journal.setPinned(id, !pinned);
                    offerUndo(`${pinned ? 'Unpinned' : 'Pinned'} “${shorten(text)}”`, () =>
                      journal.setPinned(id, pinned),
                    );
                  }),
              },
              ...(filings.length > 0
                ? [
                    {
                      label: 'Move to...',
                      // The same menu stays up, with other choices in it.
                      onPress: () => {
                        setHeld(held);
                        setIsMoving(true);
                      },
                    },
                  ]
                : []),
              {
                label: 'Open',
                onPress: () => writeEntry({ id: held.gameId, entry: held.id }),
              },
              {
                label: 'Delete',
                onPress: () =>
                  void attempt(async () => {
                    const { id, text } = held;
                    await journal.remove(id);
                    offerUndo(`Deleted “${shorten(text)}”`, () => journal.restore(id));
                  }),
              },
            ]
      }>
      <AppText numberOfLines={3}>{held.text}</AppText>
    </Menu>
  );

  return { failed, toggle, toggleStep, count, hold: setHeld, menu };
}

type EntriesProps = {
  /** The ones to show. */
  entries: Entry[];
  /** Every entry of the game, to name what these are linked to. */
  all: Entry[];
  people: Person[];
  /** For a list of one kind, which needs no headings: what finished ones are called there. */
  finished?: 'solved' | 'resolved';
};

/** Entries by kind, with everything that can be done to them in place. */
export function Entries({ entries, all, people, finished: doneName }: EntriesProps) {
  const styles = useStyles(makeStyles);
  const [showFinished, setShowFinished] = useState(false);
  const { failed, toggle, toggleStep, count, hold, menu } = useEntryActions(all);
  // What was just ticked stays in its place long enough to be seen.
  const lingering = useLingering(all);
  const { todos, discoveries, facts, notes, finished } = sortEntries(
    entries.map((entry) => (lingering.includes(entry.id) ? { ...entry, doneAt: null } : entry)),
  );

  const section = (label: string, list: Entry[]) =>
    list.length > 0 && (
      <Section
        key={label}
        label={doneName ? undefined : label}
        entries={list.map((entry) => entries.find(({ id }) => id === entry.id) ?? entry)}
        all={all}
        people={people}
        onToggle={toggle}
        onCount={count}
        onStep={toggleStep}
        onHold={hold}
      />
    );

  return (
    <>
      {menu}
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {section('To do', todos)}
      {section('Notes', [...discoveries, ...facts, ...notes])}
      {finished.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showFinished }}
          onPress={() => setShowFinished(!showFinished)}
          style={styles.fold}>
          <AppText tone="link">
            {showFinished
              ? `Hide ${doneName ?? 'finished'}`
              : `Show ${doneName ?? 'finished'} (${finished.length})`}
          </AppText>
        </Pressable>
      )}
      {showFinished && section('Finished', finished)}
    </>
  );
}

type SectionProps = Omit<EntriesProps, 'finished'> & {
  label?: string;
  onToggle: (entry: Entry) => void;
  onCount: (entry: Entry, amount: number) => void;
  onStep: (step: Step) => void;
  onHold: (entry: Entry) => void;
};

function Section({ label, entries, all, people, onToggle, onCount, onStep, onHold }: SectionProps) {
  const styles = useStyles(makeStyles);
  const { shown, moreLabel, showMore } = useMore(shownAtFirst)(entries);
  return (
    <View>
      {label && (
        <AppText variant="small" accessibilityRole="header">
          {label}
        </AppText>
      )}
      {shown.map((entry, index) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          first={index === 0}
          all={all}
          sources={entry.kind === 'todo' ? all.filter(({ id }) => isFrom(entry, id)) : []}
          names={people.filter(({ id }) => entry.personIds.includes(id)).map(({ name }) => name)}
          onToggle={() => onToggle(entry)}
          onCount={(amount) => onCount(entry, amount)}
          onStep={onStep}
          onHold={() => onHold(entry)}
        />
      ))}
      {moreLabel && (
        <Pressable accessibilityRole="button" onPress={showMore} style={styles.fold}>
          <AppText tone="link">{moreLabel}</AppText>
        </Pressable>
      )}
    </View>
  );
}

type RowProps = {
  entry: Entry;
  first: boolean;
  /** The discoveries it is about. */
  sources?: Entry[];
  /** Every entry of the game, to name what it needs. */
  all: Entry[];
  /** Said first when entries of several games are shown together. */
  gameTitle?: string;
  names: string[];
  onToggle: () => void;
  onCount: (amount: number) => void;
  onStep: (step: Step) => void;
  onHold: () => void;
};

/** Only what leaves something open can be solved. A plain note has nothing to finish. */
const canSolve = (entry: Entry) =>
  entry.kind === 'discovery' &&
  !isFact(entry) &&
  (['mystery', 'puzzle'].includes(groupOf(entry) ?? '') ||
    Boolean(entry.doneAt || entry.stage || entry.needs || entry.clues.length > 0 || entry.needsReturn));

function EntryRow({ entry, first, all, sources = [], gameTitle, names, onHold, ...on }: RowProps) {
  const { onToggle, onCount, onStep } = on;
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const done = Boolean(entry.doneAt);
  const about = [
    gameTitle,
    entry.pinned && !gameTitle && 'Pinned',
    entry.needsReturn && 'Go back',
    entry.stage && !done && stages[entry.stage],
    entry.discoveryType && discoveryTypes[entry.discoveryType],
    ...names,
    entry.place,
    entry.hidden.length > 0 && 'Something hidden',
    entry.otherPlaceIds.length > 0 &&
      `${entry.otherPlaceIds.length} other ${entry.otherPlaceIds.length === 1 ? 'place' : 'places'}`,
    ...usedFor(entry, all).map(({ text }) => `For “${shorten(text)}”`),
    ...sources.map(({ text }) => `From “${shorten(text)}”`),
    describeDay(entry.createdAt),
  ]
    .filter(Boolean)
    .join(' · ');
  const needs = whatItNeeds(entry, all);
  const known = [
    done && entry.solution && `It turned out: ${entry.solution}`,
    !done && needs && `Needs: ${needs}`,
    ...entry.clues.slice(-cluesShown).map(describeClue),
    entry.clues.length > cluesShown && `${entry.clues.length - cluesShown} more inside`,
  ].filter((words) => typeof words === 'string');
  const isCode = entry.discoveryType === 'code';
  const checklist = checklistOf(entry.steps);
  const open = () => writeEntry({ id: entry.gameId, entry: entry.id });
  const held = useHeld(onHold);
  return (
    <Animated.View style={[styles.row, first && styles.first, held.style]}>
      {entry.kind === 'todo' ? (
        <Check done={done} label={`${doneWord(entry)}: ${entry.text}`} onPress={onToggle} />
      ) : (
        // Only a to-do has a box to tick. The rest show which tab they are in.
        <View style={styles.checkArea}>
          <Glyph name={groupOf(entry) ?? 'notes'} color={colors.textMuted} />
        </View>
      )}
      <View style={styles.entry}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[entry.text, ...known, about].join('. ')}
          accessibilityHint="Opens it to edit"
          accessibilityActions={[{ name: 'menu', label: 'More actions' }]}
          onAccessibilityAction={onHold}
          onPress={open}
          onLongPress={held.hold}
          style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
          <AppText
            // A code is easier to copy by eye when every sign is as wide as the next.
            variant={isCode ? 'cardTitle' : 'body'}
            accessibilityRole="text"
            numberOfLines={4}
            tone={done ? 'textMuted' : 'text'}
            style={done && styles.done}>
            {entry.text}
          </AppText>
          {entry.details && (
            <AppText variant="small" numberOfLines={2}>
              {entry.details}
            </AppText>
          )}
          {known.map((words, index) => (
            <AppText key={index} variant="small" tone="text" numberOfLines={2}>
              {words}
            </AppText>
          ))}
          <AppText variant="small">{about}</AppText>
        </Pressable>
        {canSolve(entry) && (
          <View style={{ alignSelf: 'flex-start', paddingBottom: space.sm }}>
            <Button label={done ? 'Open again' : 'Solved'} kind="quiet" small onPress={onToggle} />
          </View>
        )}
        {isCode && !entry.hidden.includes('text') && <CopyButton text={entry.text} />}
        {entry.counter.count !== null && <CountRow entry={entry} onOpen={open} onCount={onCount} />}
        {entry.steps.length > 0 && (
          <View style={styles.steps}>
            {checklist && (
              <>
                <AppText variant="small">{describeChecklist(checklist)}</AppText>
                <ProgressBar fraction={checklist.fraction} />
              </>
            )}
            {entry.steps.map((step) => (
              <View key={step.id} style={styles.step}>
                <Check
                  done={Boolean(step.doneAt)}
                  label={`Finished: ${step.text}`}
                  onPress={() => onStep(step)}
                />
                <AppText
                  tone={step.doneAt ? 'textMuted' : 'text'}
                  style={[styles.stepText, Boolean(step.doneAt) && styles.done]}>
                  {`${step.text}${step.optional ? ' (optional)' : ''}`}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </View>
      {gameTitle && (
        // The list of pinned ones has the room, and unpinning should be easy to find there.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${entry.text}`}
          onPress={onHold}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <AppText variant="control">...</AppText>
        </Pressable>
      )}
    </Animated.View>
  );
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<'copied' | 'failed' | null>(null);
  const copy = () =>
    setStringAsync(text).then(
      (done) => setState(done ? 'copied' : 'failed'),
      () => setState('failed'),
    );
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      <Button
        label={state === 'copied' ? 'Copied' : state === 'failed' ? "Didn't copy" : 'Copy'}
        accessibilityLabel={state === 'copied' ? `Copied ${text}` : `Copy ${text}`}
        kind="quiet"
        small
        onPress={() => void copy()}
      />
    </View>
  );
}

function Check({ done: saved, label, onPress }: { done: boolean; label: string; onPress: () => void }) {
  const [done, tick] = useEarly(saved);
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      aria-checked={done}
      accessibilityLabel={label}
      onPress={() => {
        if (!done) buzz('tick');
        tick();
        onPress();
      }}
      style={styles.checkArea}>
      <CheckBox checked={done} />
    </Pressable>
  );
}

const pinnedAtFirst = 4;

/** Pinned entries of every game, for the main page, where they open under a heading of their own. */
export function PinnedEntries({ entries, games }: { entries: Entry[]; games: Game[] }) {
  const styles = useStyles(makeStyles);
  const { failed, toggle, toggleStep, count, hold, menu } = useEntryActions(entries, false);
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
  const next = nextReminder(entry.reminders, counter.count ?? 0);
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
            {/* The name is said once when it is also what is counted. */}
            {describeCount(
              counter.unit?.toLowerCase() === entry.text.toLowerCase() ? { ...counter, unit: null } : counter,
            )}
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
      {next && (
        <AppText variant="small">{next.text ? `At ${next.at}: ${next.text}` : `Tells you at ${next.at}`}</AppText>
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
    more: {
      width: 44,
      minHeight: 44,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    row: {
      flexDirection: 'row',
      borderTopWidth: 1,
      borderColor: colors.panelLine,
    },
    first: { borderTopWidth: 0 },
    checkArea: { width: 44, minHeight: 48, paddingTop: 11 },
    entry: { flex: 1 },
    words: {
      minHeight: 48,
      justifyContent: 'center',
      paddingVertical: space.sm,
    },
    done: { textDecorationLine: 'line-through' },
    steps: { gap: space.sm, paddingBottom: space.md },
    step: { flexDirection: 'row' },
    stepText: { flex: 1, paddingVertical: 12 },
    counter: { gap: space.sm, paddingBottom: space.md },
    countLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    count: { flex: 1, minHeight: 46, justifyContent: 'center' },
    countText: { textAlign: 'center' },
    pressed: { opacity: 0.6 },
  });
