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
import { useSessionGame } from '@/components/which-game';
import { openRead, openUnfiled } from '@/components/world-links';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/dates';
import { blankEntry } from '@/domain/entry';
import type { Game } from '@/domain/game';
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
  /** The player chose where it goes. Older drafts don't say. */
  picked?: boolean;
};

const blank: NoteDraft = { text: '', gameId: null, category: 'note', picked: false };

/** Older drafts are only the words. */
const toNoteDraft = (saved: NoteDraft | string | null): NoteDraft =>
  typeof saved === 'string'
    ? { ...blank, text: saved }
    : saved
      ? { ...saved, picked: saved.picked ?? saved.gameId !== null }
      : blank;

type Page = {
  note: NoteDraft;
  /** Something was typed or picked, so nothing about it changes by itself. */
  isTouched: boolean;
  /** The game of the session when the last note was saved. The next one stays where that went. */
  savedDuring?: string | null;
};

/** A page to start or come back to. Words that were taken out again don't count. */
const openPage = (note: NoteDraft): Page =>
  note.picked || note.text.trim() ? { note, isTouched: true } : { note: blank, isTouched: false };

/** An untouched page follows the session that is on. */
const noteOn = ({ note, isTouched, savedDuring }: Page, inSession: string | null): NoteDraft =>
  !isTouched && inSession && inSession !== savedDuring ? { ...blank, gameId: inSession } : note;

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

/** With less than this above the keys, Save goes beside Note and To-do. */
const roomyHeight = 420;

/** Two lines to write on, and the row of buttons under them. */
const leastBox = 110;

/** A note pad for everything. Saying which game it belongs to can wait. */
export default function NotesScreen() {
  const thoughts = useInbox();
  const draft = useDraft<NoteDraft | string>('inbox');
  const inSession = useSessionGame();
  // With the games there from the start, the picked one is first in its row.
  const games = useGames();
  if (!thoughts || !games || draft.saved === undefined || inSession === undefined) return <Screen />;
  return (
    <NotePad
      thoughts={thoughts}
      games={games}
      start={toNoteDraft(draft.saved)}
      inSession={inSession}
      onDraft={draft.keep}
      onSaved={draft.clear}
    />
  );
}

type Props = {
  thoughts: Thought[];
  games: Game[];
  start: NoteDraft;
  /** The game of the session that is on. */
  inSession: string | null;
  onDraft: (draft: NoteDraft) => void;
  onSaved: () => Promise<void>;
};

function NotePad({ thoughts, games, start, inSession, onDraft, onSaved }: Props) {
  const { inbox, entries, ownTabs } = useJournal();
  const offerUndo = useUndo();
  const [page, setPage] = useState(() => openPage(start));
  const draft = noteOn(page, inSession);
  const { saving, problem, run, clearProblem } = useSave();
  // This page is never closed, so each visit puts the picked game and category in front again.
  const [visit, setVisit] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setVisit((count) => count + 1);
      setPage((last) => (last.isTouched ? openPage(last.note) : last));
    }, []),
  );
  const filing = toFiling(draft, games);
  const game = games.find(({ id }) => id === filing.gameId);
  const isTodo = Boolean(game) && filing.category === 'todo';
  const todo: EntryDraft = { ...newDraft('todo'), ...draft.goal, text: draft.text };
  // Only a to-do of a game has steps or a count. Anywhere else they are saved as words, so none are lost.
  const spare = isTodo ? '' : goalWords(todo);

  const keys = useKeys();
  const { height, fontScale } = useWindowDimensions();
  const { top } = useScreenInsets();
  const [windowHeight, setWindowHeight] = useState(0);
  const [boxHeight, setBoxHeight] = useState(0);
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
    setPage({ note: next, isTouched: true });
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
      setPage({ note: game ? { ...blank, ...filing } : blank, isTouched: false, savedDuring: inSession });
      await onSaved();
      offerUndo(`Saved to ${where}`, undo, { open });
    });

  const name = isTodo ? nameFor(todo) : null;
  const isEmpty = !draft.text.trim() && !name && !spare;
  const saveButton = <Button label="Save" disabled={saving || isEmpty} onPress={() => void save()} />;
  // The box takes what the rest leaves, so Save stays above the keys. Where even that is too little,
  // nothing is squeezed and the page scrolls.
  const above = fits ? height - keys - top - space.md - space.sm : null;
  const others = windowHeight - boxHeight;
  const isTight = above !== null && above < roomyHeight * fontScale && game !== undefined;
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
          style={!fits && { flexGrow: 1 }}
          onLayout={({ nativeEvent }) => setWindowHeight(nativeEvent.layout.height)}>
          <Panel main label="Write it down">
            <View
              style={!fits && { flexGrow: 1 }}
              onLayout={({ nativeEvent }) => setBoxHeight(nativeEvent.layout.height)}>
              <Field
                label="Note"
                hideLabel
                autoCorrect
                autoCapitalize="sentences"
                lines={isTodo || keys !== null ? 3 : 7}
                height={above === null ? undefined : Math.max(leastBox * fontScale, above - others)}
                fills
                gameId={filing.gameId ?? undefined}
                placeholder={name ? `“${name}” if you leave this empty` : 'Anything. A game can wait.'}
                value={draft.text}
                onChangeText={(text) => change({ text })}
              />
            </View>
            <FilingRows
              key={visit}
              filing={filing}
              onChange={(part) => change({ ...part, picked: true })}
              beside={isTight && saveButton}
            />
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
            {!isTight && saveButton}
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
