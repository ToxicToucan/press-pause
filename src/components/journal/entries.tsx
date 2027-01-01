/**
 * A list of notes and to-dos, as every page shows them. What can be done with one is in entry-
 * actions.tsx.
 */

import { setStringAsync } from 'expo-clipboard';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { stages, usedFor, whatItNeeds } from '@/domain/journal/clues';
import { describeDay } from '@/domain/basics/dates';
import {
  checklistOf,
  describeChecklist,
  isAbout,
  isFrom,
  openNotes,
  sortEntries,
  wordsOf,
  type Entry,
  type Step,
} from '@/domain/journal/entry';
import { discoveryTypes } from '@/domain/journal/entry-kinds';
import { canSolve, groupOf } from '@/domain/journal/note-categories';
import { titleOf, toWords } from '@/domain/writing/markdown';
import type { Person } from '@/domain/world/person';
import { useToday } from '@/state/today';
import { space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check, checkArea } from '@/components/ui/check-row';
import { useShakeThenHold, useJustFinished } from '@/components/touch/motion';
import { ProgressBar } from '@/components/ui/progress-bar';
import { SwipeRow, type SwipeButton } from '@/components/touch/swipe-row';
import { useShowMore } from '@/components/ui/use-show-more';
import { RowSketch, useSketchCount } from '@/components/sketch/sketch-list';

import { StepList } from './step-list';
import { openRead } from './game-routes';
import { Glyph } from './write-choice';
import { writeEntry, shorten, doneWord, useEntryActions } from './entry-actions';
import { CountRow } from './count-row';

const shownAtFirst = 6;

type EntriesProps = {
  /** The ones to show. */
  entries: Entry[];
  /** Every entry of the game, to name what these are linked to. */
  all: Entry[];
  people: Person[];
  /** For a list of one kind, which needs no headings: what finished ones are called there. */
  finished?: 'solved';
  /** It is one folder of Notepad mode, so the order the player gave it there counts here too. */
  byHand?: boolean;
  /** What the page around them says already, such as the place they are about. No row repeats it. */
  said?: string;
};

/** Entries by kind, with everything that can be done to them in place. */
export function Entries({ entries, all, people, finished: doneName, byHand, said }: EntriesProps) {
  const styles = useStyles(makeStyles);
  const [showFinished, setShowFinished] = useState(false);
  const { failed, toggle, toggleStep, orderSteps, count, remove, swipes, hold, menu } = useEntryActions(all);
  // What was just ticked stays in its place long enough to be seen.
  const lingering = useJustFinished(all);
  const sorted = sortEntries(
    entries.map((entry) => (lingering.includes(entry.id) ? { ...entry, doneAt: null } : entry)),
    byHand,
  );
  const { todos, finished } = sorted;
  /** By their id, because a long game has thousands. */
  const known = new Map(entries.map((entry) => [entry.id, entry]));

  /** A heading with its entries, or nothing when there are none. */
  const section = (label: string, list: Entry[]) =>
    list.length > 0 && (
      <Section
        key={label}
        label={doneName ? undefined : label}
        entries={list.map((entry) => known.get(entry.id) ?? entry)}
        all={all}
        people={people}
        said={said}
        onToggle={toggle}
        onCount={count}
        onStep={toggleStep}
        onOrder={orderSteps}
        onRemoveStep={remove}
        swipes={swipes}
        onHold={hold}
      />
    );

  return (
    <>
      {menu}
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {section('To do', todos)}
      {section('Notes', openNotes(sorted, byHand))}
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

type SectionProps = Omit<EntriesProps, 'finished' | 'byHand'> & {
  label?: string;
  onToggle: (entry: Entry) => void;
  onCount: (entry: Entry, amount: number) => void;
  onStep: (step: Step) => void;
  /** The steps in another order, because of this one. */
  onOrder: (entry: Entry, order: string[], moved: Step) => void;
  onRemoveStep: (step: Step) => void;
  swipes: (entry: Entry) => SwipeButton[];
  onHold: (entry: Entry) => void;
};

/** Entries of one kind under their heading. */
function Section({
  label,
  entries,
  all,
  people,
  said,
  onToggle,
  onCount,
  onStep,
  onOrder,
  onRemoveStep,
  swipes,
  onHold,
}: SectionProps) {
  const styles = useStyles(makeStyles);
  // Long lists start short, and grow when the player asks for more.
  const { shown, moreLabel, showMore } = useShowMore(shownAtFirst)(entries);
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
          said={said}
          sources={entry.kind === 'todo' ? all.filter(({ id }) => isFrom(entry, id)) : []}
          names={people.filter(({ id }) => entry.personIds.includes(id)).map(({ name }) => name)}
          onToggle={() => onToggle(entry)}
          onCount={(amount) => onCount(entry, amount)}
          onStep={onStep}
          onOrder={(order, moved) => onOrder(entry, order, moved)}
          onRemoveStep={onRemoveStep}
          swipes={swipes(entry)}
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
  said?: string;
  names: string[];
  onToggle: () => void;
  onCount: (amount: number) => void;
  onStep: (step: Step) => void;
  onOrder: (order: string[], moved: Step) => void;
  onRemoveStep: (step: Step) => void;
  /** The buttons that a swipe to the left shows. */
  swipes: SwipeButton[];
  onHold: () => void;
};

/**
 * One note or to-do: its words, a line of facts, and its tools.
 *
 * Trip of a note, stop 7 of 7: `useEntries` had a new answer, so there is one more of these.
 */
export function EntryRow({
  entry,
  first,
  all,
  sources = [],
  gameTitle,
  said,
  names,
  swipes,
  onHold,
  ...on
}: RowProps) {
  const { onToggle, onCount, onStep, onOrder, onRemoveStep } = on;
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const done = Boolean(entry.doneAt);
  const sketches = useSketchCount(entry);
  // An empty line between two paragraphs would take one of the few there are.
  const words = wordsOf(entry).replace(/\n\s*\n/g, '\n');
  const written = describeDay(entry.createdAt, useToday());
  const about = [
    gameTitle,
    entry.pinned && !gameTitle && 'Pinned',
    entry.needsReturn && !entry.stage && 'Go back',
    entry.discoveryType && discoveryTypes[entry.discoveryType],
    ...names,
    entry.place,
    entry.hidden.length > 0 && 'Something hidden',
    entry.otherPlaceIds.length > 0 &&
      `${entry.otherPlaceIds.length} other ${entry.otherPlaceIds.length === 1 ? 'place' : 'places'}`,
    ...usedFor(entry, all).map(({ text }) => `For “${shorten(text)}”`),
    ...all.filter(({ id }) => isAbout(entry, id)).map(({ text }) => `About “${shorten(text)}”`),
    ...sources.map(({ text }) => `From “${shorten(text)}”`),
    sketches > 1 && `${sketches} drawings`,
    entry.clues.length > 0 && `${entry.clues.length} ${entry.clues.length === 1 ? 'clue' : 'clues'}`,
    // Most of what is on the page was written today, so only another day is worth saying.
    written !== 'Today' && written,
  ]
    .filter((fact) => fact && fact !== said)
    .join(' · ');
  const needs = whatItNeeds(entry, all);
  const known = [
    done && entry.solution && `It turned out: ${toWords(entry.solution)}`,
    !done && [entry.stage && stages[entry.stage], needs && `Needs: ${needs}`].filter(Boolean).join('. '),
  ].filter((fact) => typeof fact === 'string' && fact !== '');
  // Its page has the buttons that change it, so a long list of items stays short.
  const amount = entry.kind === 'todo' ? null : entry.counter.count;
  // What can be done right here, without opening the note. Each part only shows when the note has it.
  const isCode = entry.discoveryType === 'code';
  const open = () => openRead({ id: entry.gameId, entry: entry.id });
  const held = useShakeThenHold(onHold);
  const canTick = entry.kind === 'todo' || canSolve(entry);
  return (
    <SwipeRow
      right={canTick ? { label: done ? 'Open again' : doneWord(entry), onDo: onToggle } : undefined}
      left={swipes}>
      <Animated.View style={[styles.row, first && styles.first, held.style]}>
        {entry.kind === 'todo' ? (
          <Check done={done} label={`${doneWord(entry)}: ${words}`} onPress={onToggle} />
        ) : (
          // Only a to-do has a box to tick. The rest show which tab they are in.
          <View style={styles.checkArea}>
            <Glyph name={groupOf(entry) ?? 'notes'} color={colors.textMuted} />
          </View>
        )}
        <View style={styles.entry}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[words, amount !== null && `${amount} of them`, ...known, about]
              .filter(Boolean)
              .join('. ')}
            accessibilityHint="Opens it to read, hear or change"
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
              {words}
            </AppText>
            {entry.details && (
              <AppText variant="small" numberOfLines={2}>
                {toWords(entry.details)}
              </AppText>
            )}
            {known.map((fact, index) => (
              <AppText key={index} variant="small" tone="text" numberOfLines={2}>
                {fact}
              </AppText>
            ))}
            {about !== '' && <AppText variant="small">{about}</AppText>}
          </Pressable>
          <EntryTools entry={entry} inRow {...{ onToggle, onCount, onStep, onOrder, onRemoveStep }} />
        </View>
        {amount !== null && <AppText style={styles.amount}>×{amount}</AppText>}
        <RowSketch entry={entry} />
        {/* Holding the row does the same, but nothing on it says so. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${words}`}
          onPress={onHold}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <AppText variant="control" tone="textMuted">
            ...
          </AppText>
        </Pressable>
      </Animated.View>
    </SwipeRow>
  );
}

type ToolsProps = Pick<RowProps, 'entry' | 'onToggle' | 'onCount' | 'onStep' | 'onOrder' | 'onRemoveStep'> & {
  /** The row says how many there are by itself. */
  inRow?: boolean;
};

/** What can be done with an entry under its words: solve it, copy it, count, and tick its steps. */
export function EntryTools({ entry, inRow, onToggle, onCount, onStep, onOrder, onRemoveStep }: ToolsProps) {
  const styles = useStyles(makeStyles);
  const done = Boolean(entry.doneAt);
  const isCode = entry.discoveryType === 'code';
  const checklist = checklistOf(entry.steps);
  const edit = () => writeEntry({ id: entry.gameId, entry: entry.id });
  return (
    <>
      {canSolve(entry) && (
        <View style={{ alignSelf: 'flex-start', paddingBottom: space.sm }}>
          <Button
            label={done ? 'Open again' : 'Solved'}
            accessibilityLabel={`${done ? 'Open again' : 'Solved'}: ${titleOf(entry.text)}`}
            kind="quiet"
            small
            onPress={onToggle}
          />
        </View>
      )}
      {isCode && !entry.hidden.includes('text') && <CopyButton text={entry.text} />}
      {entry.counter.count !== null && !(inRow && entry.kind !== 'todo') && (
        <CountRow entry={entry} onOpen={edit} onCount={onCount} />
      )}
      {entry.steps.length > 0 && (
        <View style={styles.steps}>
          {checklist && (
            <>
              <AppText variant="small">{describeChecklist(checklist)}</AppText>
              <ProgressBar fraction={checklist.fraction} />
            </>
          )}
          <StepList
            steps={entry.steps}
            onStep={onStep}
            onOrder={onOrder}
            onRemove={onRemoveStep}
            onOpen={edit}
          />
        </View>
      )}
    </>
  );
}

/** Copies a code. */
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

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    amount: { alignSelf: 'flex-start', paddingTop: 10 },
    more: {
      alignSelf: 'flex-start',
      width: 44,
      height: 44,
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
    checkArea,
    entry: { flex: 1 },
    words: {
      minHeight: 48,
      justifyContent: 'center',
      paddingVertical: space.sm,
    },
    done: { textDecorationLine: 'line-through' },
    steps: { gap: space.sm, paddingBottom: space.md },
    pressed: { opacity: 0.6 },
  });
