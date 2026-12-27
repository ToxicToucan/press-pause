import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { goalWords, GoalFields, nameFor, newDraft, readGoal, type EntryDraft } from '@/components/entry-form';
import { Field } from '@/components/field';
import { FilingRows, toFiling, type Filing } from '@/components/filing-rows';
import { Problem, useSave } from '@/components/form-screen';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { openRead, openUnfiled } from '@/components/world-links';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/dates';
import { blankEntry } from '@/domain/entry';
import { toWords } from '@/domain/markdown';
import { fileAs, filedIn } from '@/domain/memo';
import { useDraft } from '@/state/drafts';
import { useGames, useInbox, useJournal } from '@/state/journal-provider';
import type { Thought } from '@/storage/inbox';
import { space } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

type NoteDraft = Filing & {
  text: string;
  /** The steps or the count of a to-do, as typed. They wait here while something else is picked. */
  goal?: Partial<EntryDraft>;
};

const blank: NoteDraft = { text: '', gameId: null, category: 'note' };

/** Older drafts are only the words. */
const toNoteDraft = (saved: NoteDraft | string | null): NoteDraft =>
  typeof saved === 'string' ? { ...blank, text: saved } : (saved ?? blank);

/** How much of the screen the keys take, or null while they are down. */
function useKeys() {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) =>
      setHeight(endCoordinates.height),
    );
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeight(null));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return height;
}

/** Room for a few lines, the choices under them and Save. */
const leastHeight = 300;

/** A note pad for everything. Saying which game it belongs to can wait. */
export default function NotesScreen() {
  const thoughts = useInbox();
  const draft = useDraft<NoteDraft | string>('inbox');
  if (!thoughts || draft.saved === undefined) return <Screen />;
  return (
    <NotePad
      thoughts={thoughts}
      start={toNoteDraft(draft.saved)}
      onDraft={draft.keep}
      onSaved={draft.clear}
    />
  );
}

type Props = {
  thoughts: Thought[];
  start: NoteDraft;
  onDraft: (draft: NoteDraft) => void;
  onSaved: () => Promise<void>;
};

function NotePad({ thoughts, start, onDraft, onSaved }: Props) {
  const { inbox, entries, ownTabs } = useJournal();
  const games = useGames() ?? [];
  const offerUndo = useUndo();
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  // This page is never closed, so each visit puts the picked game and category in front again.
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => setVisit((count) => count + 1), []));
  const filing = toFiling(draft, games);
  const game = games.find(({ id }) => id === filing.gameId);
  const isTodo = Boolean(game) && filing.category === 'todo';
  const todo: EntryDraft = { ...newDraft('todo'), ...draft.goal, text: draft.text };
  // Only a to-do of a game has steps or a count. Anywhere else they are saved as words, so none are lost.
  const spare = isTodo ? '' : goalWords(todo);

  const keys = useKeys();
  const { height, fontScale } = useWindowDimensions();
  const { top } = useScreenInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  // A to-do can be longer than what the keys leave, so its page scrolls like any other form.
  const fits = keys !== null && !isTodo;
  useEffect(() => {
    if (fits) scroller.current?.scrollTo({ y: 0, animated: false });
  }, [fits]);
  // iOS only brings a box above the keys when the page had room to scroll before they came.
  const scrolled = useRef(0);
  useEffect(() => {
    if (keys === null || !isTodo) return;
    TextInput.State.currentlyFocusedInput()?.measureInWindow((_x, y, _width, tall) => {
      const hidden = y + tall + space.md - (height - keys);
      if (hidden > 0) scroller.current?.scrollTo({ y: scrolled.current + hidden });
    });
  }, [keys, isTodo, height]);

  function change(part: Partial<NoteDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  const save = () =>
    run(async () => {
      const text = [draft.text, spare].filter((words) => words.trim()).join('\n');
      let undo: () => Promise<unknown>;
      let open: () => void;
      let where: string;
      if (game) {
        const own = await ownTabs.list(game.id);
        const { id } = await entries.add({
          ...blankEntry,
          ...fileAs(filing.category, own),
          ...(isTodo && readGoal(todo)),
          gameId: game.id,
          text: text || (nameFor(todo) ?? ''),
        });
        undo = () => entries.remove(id);
        open = () => openRead({ id: game.id, entry: id });
        where = `${game.title}, ${filedIn(filing.category, own)}`;
      } else {
        const id = await inbox.add(text);
        undo = () => inbox.remove(id);
        open = () => openUnfiled(id);
        where = mainTabs.inbox;
      }
      // The next note is often about the same game.
      setDraft(game ? { ...blank, ...filing } : blank);
      await onSaved();
      offerUndo(`Saved to ${where}`, undo, { open });
    });

  const name = isTodo ? nameFor(todo) : null;
  const isEmpty = !draft.text.trim() && !name && !spare;
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      enabled={isTodo}>
      <Screen
        scroller={scroller}
        onScroll={({ nativeEvent }) => {
          scrolled.current = nativeEvent.contentOffset.y;
        }}>
        {!fits && <AppText variant="screenTitle">{mainTabs.inbox}</AppText>}
        <View
          style={
            fits
              ? // Save stays above the keys, and the line being written with it.
                { height: Math.max(leastHeight * fontScale, height - keys - top - space.md - space.sm) }
              : { flexGrow: 1 }
          }>
          <Panel main label="Write it down">
            <Field
              label="Note"
              hideLabel
              autoCorrect
              autoCapitalize="sentences"
              lines={isTodo || keys !== null ? 3 : 7}
              fills
              gameId={filing.gameId ?? undefined}
              placeholder={name ? `“${name}” if you leave this empty` : 'Anything. A game can wait.'}
              value={draft.text}
              onChangeText={(text) => change({ text })}
            />
            <FilingRows key={visit} filing={filing} onChange={change} />
            {isTodo && (
              <GoalFields draft={todo} change={(part) => change({ goal: { ...draft.goal, ...part } })} />
            )}
            {spare !== '' && (
              <AppText variant="small">
                {`${todo.hasSteps ? 'Your steps' : 'What you count'} will be saved as text. ${
                  game ? 'Pick To-do' : 'Pick a game and To-do'
                } to tick ${todo.hasSteps ? 'them' : 'it'} off.`}
              </AppText>
            )}
            <Problem text={problem} />
            <Button label="Save" disabled={saving || isEmpty} onPress={() => void save()} />
          </Panel>
        </View>
        {thoughts.length > 0 && (
          <Panel label="No game yet" note={String(thoughts.length)}>
            <View>
              {thoughts.map((thought) => (
                <LinkRow
                  key={thought.id}
                  label={toWords(thought.text)}
                  about={describeDay(thought.createdAt)}
                  onPress={() => openUnfiled(thought.id)}
                />
              ))}
            </View>
          </Panel>
        )}
        {/* What is below can still be scrolled to. */}
        {fits && <View style={{ height: keys }} />}
      </Screen>
    </KeyboardAvoidingView>
  );
}
