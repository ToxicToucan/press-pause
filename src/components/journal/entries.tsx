import { setStringAsync } from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { stages, usedFor, whatItNeeds } from '@/domain/journal/clues';
import { describeCount, fraction, nextReminder } from '@/domain/journal/counter';
import { describeDay } from '@/domain/basics/dates';
import {
  canStartOver,
  checklistOf,
  describeChecklist,
  discoveryTypes,
  entryKinds,
  isAbout,
  isFrom,
  openNotes,
  openRelatives,
  sortEntries,
  wordsOf,
  type Entry,
  type EntryKind,
  type Step,
} from '@/domain/journal/entry';
import { entryDocument } from '@/domain/writing/document';
import { canSolve, filingsFor, groupOf, type Filing, type FindGroup } from '@/domain/journal/finds';
import type { Game } from '@/domain/games/game';
import { titleOf, toWords } from '@/domain/writing/markdown';
import type { Person } from '@/domain/world/person';
import { buzz } from '@/state/feel';
import { useJournal } from '@/state/journal-context';
import { useGame, useOwnTabs } from '@/state/records';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Check, checkArea } from '@/components/ui/check-row';
import { useHeld, useLingering } from '@/components/touch/feel';
import { chooseHidden } from './hidden';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useScriptUse } from '@/components/scripts/script-notes';
import { ShareAs, withoutHidden } from '@/components/sharing/share-as';
import { StepList } from './step-list';
import { useUndo } from '@/components/ui/undo';
import { useMore } from '@/components/ui/use-more';
import { openRead } from './world-links';
import { Glyph } from './write-choice';

export type WriteParams = {
  id: string;
  kind?: EntryKind;
  entry?: string;
  source?: string;
  /** What a new note is about, when that is another entry, such as the one a pin stands for. */
  about?: string;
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

/** Opens the form for a new entry, or for an old one when `entry` is set. To read one, use `openRead`. */
export const writeEntry = (params: WriteParams) => router.push({ pathname: '/game/[id]/write', params });

const shownAtFirst = 6;

export const shorten = (text: string, most = 40) => {
  const letters = Array.from(toWords(text).replace(/\s+/g, ' ').trim());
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

export function doneWord({ kind }: Entry): string {
  return kind === 'discovery' ? 'Solved' : 'Finished';
}

/**
 * Everything that can be done to an entry without opening it. In Notepad mode it is open already, or a tap
 * away. `movesOf` adds what moves it among the others there.
 */
export function useEntryActions(
  all: Entry[],
  isInNotepad = false,
  movesOf: (entry: Entry) => MenuItem[] = () => [],
) {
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
      const verb = done ? doneWord(entry) : 'Opened again';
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
        moved && `${after.doneAt ? 'Finished' : 'Opened again'} “${shorten(entry.text)}”`,
        describeReached(before, after),
      ].filter(Boolean);
      // The opposite button undoes a plain count, so only these get a message.
      if (messages.length > 0) offerUndo(messages.join('. '), () => journal.putBack(entry.id, before));
    });

  const toggleStep = ({ id, text, doneAt }: Step) =>
    attempt(async () => {
      await journal.setDone(id, !doneAt);
      offerUndo(`${doneAt ? 'Opened again' : 'Finished'} “${shorten(text)}”`, async () => {
        await journal.setDone(id, Boolean(doneAt));
      });
    });

  const orderSteps = ({ id, steps }: Entry, order: string[], { text }: Step) =>
    attempt(async () => {
      await journal.orderSteps(id, order);
      offerUndo(`Moved “${shorten(text)}”`, () =>
        journal.orderSteps(
          id,
          steps.map((step) => step.id),
        ),
      );
    });

  const remove = ({ id, text }: { id: string; text: string }) =>
    attempt(async () => {
      await journal.remove(id);
      offerUndo(`Deleted “${shorten(text)}”`, () => journal.restore(id));
    });

  const [held, setHeld] = useState<Entry | null>(null);
  /** The menu shows where it can go instead of what can be done. */
  const [isMoving, setIsMoving] = useState(false);
  const ownTabs = useOwnTabs(held?.gameId ?? '');
  const scriptUse = useScriptUse(held && { gameId: held.gameId, source: 'entry', sourceId: held.id });
  const filings = held ? filingsFor(held, ownTabs ?? []) : [];
  const file = (
    { id, gameId, text, kind, discoveryType, tabId, position }: Entry,
    label: string,
    filing: Filing,
  ) =>
    attempt(async () => {
      await journal.file(id, filing);
      offerUndo(
        `Moved “${shorten(text, 24)}” to ${label}`,
        () => journal.file(id, { kind, discoveryType, tabId }, position),
        isInNotepad ? undefined : { open: () => openRead({ id: gameId, entry: id }) },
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
              ...(held.kind === 'todo' && !held.parentId && !held.doneAt
                ? [
                    {
                      label: held.goalAt ? 'Not a goal any more' : 'Make it a goal',
                      onPress: () =>
                        void attempt(async () => {
                          const { id, goalAt, text } = held;
                          await journal.setGoal(id, !goalAt);
                          offerUndo(`“${shorten(text)}” is ${goalAt ? 'no goal any more' : 'a goal now'}`, () =>
                            journal.setGoal(id, Boolean(goalAt), goalAt),
                          );
                        }),
                    },
                  ]
                : []),
              ...movesOf(held),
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
              ...(canStartOver(held)
                ? [
                    {
                      label: 'Start over',
                      onPress: () =>
                        void attempt(async () => {
                          offerUndo(
                            `Started “${shorten(held.text)}” over`,
                            await journal.startOver(held.id),
                          );
                        }),
                    },
                  ]
                : []),
              ...scriptUse,
              ...(isInNotepad
                ? [
                    {
                      label: 'Details',
                      onPress: () => openRead({ id: held.gameId, entry: held.id }),
                    },
                    {
                      label: held.hidden.length > 0 ? 'Change what’s hidden' : 'Hide spoilers',
                      onPress: () => chooseHidden(held.gameId, 'entry', held.id),
                    },
                  ]
                : [
                    {
                      label: 'Listen',
                      onPress: () => openRead({ id: held.gameId, entry: held.id, play: 'yes' }),
                    },
                    {
                      label: 'Edit',
                      onPress: () => writeEntry({ id: held.gameId, entry: held.id }),
                    },
                  ]),
              { label: 'Share', onPress: () => setSharedId(held.id) },
              {
                label: 'Delete',
                onPress: () => void remove(held),
              },
            ]
      }>
      <AppText numberOfLines={3}>{wordsOf(held)}</AppText>
    </Menu>
  );

  const [sharedId, setSharedId] = useState<string | null>(null);
  // Looked up again, because in Notepad mode the last letters may have come after the menu.
  const shared = all.find(({ id }) => id === sharedId);
  const sharedGame = useGame(shared?.gameId ?? '');
  const sharedTabs = useOwnTabs(shared?.gameId ?? '');
  const shareMenu = shared && sharedGame && sharedTabs && (
    <ShareAs
      document={entryDocument(shared, { all, tabs: sharedTabs, gameTitle: sharedGame.title })}
      note={shared.hidden.length > 0 ? withoutHidden : undefined}
      onClose={() => setSharedId(null)}
    />
  );

  return {
    failed,
    toggle,
    toggleStep,
    orderSteps,
    count,
    remove,
    hold: setHeld,
    menu: (
      <>
        {menu}
        {shareMenu}
      </>
    ),
  };
}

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
  const { failed, toggle, toggleStep, orderSteps, count, remove, hold, menu } = useEntryActions(all);
  // What was just ticked stays in its place long enough to be seen.
  const lingering = useLingering(all);
  const sorted = sortEntries(
    entries.map((entry) => (lingering.includes(entry.id) ? { ...entry, doneAt: null } : entry)),
    byHand,
  );
  const { todos, finished } = sorted;

  const section = (label: string, list: Entry[]) =>
    list.length > 0 && (
      <Section
        key={label}
        label={doneName ? undefined : label}
        entries={list.map((entry) => entries.find(({ id }) => id === entry.id) ?? entry)}
        all={all}
        people={people}
        said={said}
        onToggle={toggle}
        onCount={count}
        onStep={toggleStep}
        onOrder={orderSteps}
        onRemoveStep={remove}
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
  onHold: (entry: Entry) => void;
};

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
  onHold,
}: SectionProps) {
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
          said={said}
          sources={entry.kind === 'todo' ? all.filter(({ id }) => isFrom(entry, id)) : []}
          names={people.filter(({ id }) => entry.personIds.includes(id)).map(({ name }) => name)}
          onToggle={() => onToggle(entry)}
          onCount={(amount) => onCount(entry, amount)}
          onStep={onStep}
          onOrder={(order, moved) => onOrder(entry, order, moved)}
          onRemoveStep={onRemoveStep}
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
  onHold: () => void;
};

function EntryRow({ entry, first, all, sources = [], gameTitle, said, names, onHold, ...on }: RowProps) {
  const { onToggle, onCount, onStep, onOrder, onRemoveStep } = on;
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const done = Boolean(entry.doneAt);
  // An empty line between two paragraphs would take one of the few there are.
  const words = wordsOf(entry).replace(/\n\s*\n/g, '\n');
  const written = describeDay(entry.createdAt);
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
  const isCode = entry.discoveryType === 'code';
  const open = () => openRead({ id: entry.gameId, entry: entry.id });
  const held = useHeld(onHold);
  return (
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
    counter: { gap: space.sm, paddingBottom: space.md },
    countLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    count: { flex: 1, minHeight: 46, justifyContent: 'center' },
    countText: { textAlign: 'center' },
    pressed: { opacity: 0.6 },
  });
