/** Quick add: a large box to write in, and what has no game yet. */

import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { goalWords, nameFor, newDraft, readGoal, type EntryDraft } from '@/components/journal/entry-draft';
import { GoalFields } from '@/components/journal/goal-fields';
import { Field } from '@/components/writing/field';
import { FilingPicks, FilingRows, toFiling, type Filing } from '@/components/journal/filing-rows';
import { Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { AddRow, usePhotosToAdd, type PhotosToAdd } from '@/components/pictures/new-photos';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';
import { useSessionGame } from '@/components/journal/which-game';
import { withSpots } from '@/components/journal/may-help';
import { openDrawing, openRead, openUnfiled } from '@/components/journal/game-routes';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/basics/dates';
import { blankEntry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import type { Photo } from '@/domain/pictures/picture';
import { toWords } from '@/domain/writing/markdown';
import { fileAs, filedIn } from '@/domain/writing/memo';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGames, useInbox } from '@/state/records';
import { useShortcut } from '@/state/shortcuts';
import { play } from '@/state/sounds';
import { useToday } from '@/state/today';
import type { Thought } from '@/storage/inbox';
import { space } from '@/theme';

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

/** A note pad for everything. Saying which game it belongs to can wait. */
export default function NotesScreen() {
  const thoughts = useInbox();
  const draft = useDraft<NoteDraft | string>('inbox');
  const newPhotos = usePhotosToAdd('inbox');
  const inSession = useSessionGame();
  // With the games there from the start, the picked one is first in its row.
  const games = useGames();
  if (!thoughts || !games || inSession === undefined) return <Screen />;
  if (draft.saved === undefined || !newPhotos.photos) return <Screen />;
  return (
    <NotePad
      thoughts={thoughts}
      games={games}
      start={toNoteDraft(draft.saved)}
      inSession={inSession}
      newPhotos={{ ...newPhotos, photos: newPhotos.photos }}
      onDraft={draft.keep}
      onSave={draft.save}
    />
  );
}

type Props = {
  thoughts: Thought[];
  games: Game[];
  start: NoteDraft;
  /** The game of the session that is on. */
  inSession: string | null;
  newPhotos: PhotosToAdd & { photos: Photo[] };
  onDraft: (draft: NoteDraft) => void;
  /** Takes the draft away together with what it saves. */
  onSave: <T>(work: (key: string) => Promise<T>) => Promise<T>;
};

/** The box to write a note in, with the notes that have no game yet under it. */
function NotePad({ thoughts, games, start, inSession, newPhotos, onDraft, onSave }: Props) {
  const now = useToday();
  const journal = useJournal();
  const { inbox, entries, ownTabs } = journal;
  const { photos } = newPhotos;
  const offerUndo = useUndo();
  const [page, setPage] = useState(() => openPage(start));
  const draft = noteOn(page, inSession);
  const { saving, problem, run, clearProblem } = useSave();
  const isFocused = useIsFocused();
  // This page is never closed, so each visit puts the picked game and category in front again.
  const [visit, setVisit] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setVisit((count) => count + 1);
      setPage((last) => (last.isTouched ? openPage(last.note) : last));
    }, []),
  );
  // Where the note goes: the game and category that were picked. A game that is gone by now counts as none.
  const filing = toFiling(draft, games);
  const game = games.find(({ id }) => id === filing.gameId);
  const isTodo = Boolean(game) && filing.category === 'todo';
  const todo: EntryDraft = { ...newDraft('todo'), ...draft.goal, text: draft.text };
  // Only a to-do of a game has steps or a count. Anywhere else they are saved as words, so none are lost.
  const spare = isTodo ? '' : goalWords(todo);

  // Every tap and letter comes through here. It shows the change, and the draft is written down at once.
  function change(part: Partial<NoteDraft>) {
    const next = { ...draft, ...part };
    setPage({ note: next, isTouched: true });
    clearProblem();
    onDraft(next);
  }

  const pickFiling = (part: Partial<Filing>) => change({ ...part, picked: true });

  /** With `draws` a drawing of the saved note opens. */
  const save = (draws = false) =>
    run(async () => {
      const text = [draft.text, spare].filter((words) => words.trim()).join('\n');
      let undo: () => Promise<unknown>;
      let open: () => void;
      let said: string;
      let draw: (() => void) | null = null;
      // With a game it becomes an entry of that game. Without one it waits in Unfiled, further below.
      if (game) {
        const own = await ownTabs.list(game.id);
        const entry = {
          ...blankEntry,
          ...fileAs(filing.category, own),
          ...(isTodo && readGoal(todo)),
          gameId: game.id,
          text: text || nameFor(todo) || 'Photo',
          photos,
        };
        const { id } = await onSave((key) => entries.add(entry, key));
        undo = () => entries.remove(id);
        open = () => openRead({ id: game.id, entry: id });
        if (draws) draw = () => openDrawing({ id: game.id, entry: id });
        said = `Saved to ${game.title}, ${filedIn(filing.category, own)}`;
        said = await withSpots(await newPhotos.tell(said), journal, game.id, [id]);
        newPhotos.clear();
      } else {
        const id = await onSave((key) => inbox.add(text, key));
        undo = () => inbox.remove(id);
        open = () => openUnfiled(id);
        said = `Saved to ${mainTabs.inbox}`;
      }
      // The next note is often about the same game.
      setPage({ note: game ? { ...blank, ...filing } : blank, isTouched: false, savedDuring: inSession });
      play('file');
      if (draw) return draw();
      offerUndo(said, undo, { open });
    });

  const name = isTodo ? nameFor(todo) : null;
  const isEmpty = !draft.text.trim() && !name && !spare && photos.length === 0;
  // A note without a game has no page for them.
  // Nothing written, still saving, or photos without a game to put them in: Save has to wait.
  const needsGame = photos.length > 0 && !game;
  const why = needsGame
    ? games.length > 0
      ? 'Pick a game for the photo first.'
      : 'Add a game for the photo first.'
    : isEmpty && 'Write something first.';
  useShortcut('save', isFocused && !saving && !why ? () => void save() : null);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <Screen>
        <View style={styles.head}>
          <AppText variant="screenTitle" style={styles.title}>
            {mainTabs.inbox}
          </AppText>
          <Button
            label="To-dos"
            accessibilityHint="Shows the to-dos of all your games"
            kind="quiet"
            small
            icon={(color) => <TabGlyph name="select" color={color} />}
            onPress={() => router.push('/to-dos')}
          />
        </View>
        <Panel main label="Write it down">
          <Field
            label="Note"
            hideLabel
            autoCorrect
            autoCapitalize="sentences"
            lines={isTodo ? 3 : 7}
            fills
            gameId={filing.gameId ?? undefined}
            placeholder={name ? `“${name}” if you leave this empty` : 'Anything. A game can wait.'}
            value={draft.text}
            onChangeText={(text) => change({ text })}
            row={(shrink) => (
              <FilingPicks
                filing={filing}
                onChange={pickFiling}
                save={{
                  disabled: saving,
                  why,
                  onPress: () => {
                    // The message with Undo is on the page.
                    shrink();
                    void save();
                  },
                }}
              />
            )}
          />
          <FilingRows key={visit} filing={filing} onChange={pickFiling} />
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
          <AddRow photos={photos} change={newPhotos.change}>
            <Button
              label="+ Draw"
              kind="quiet"
              small
              accessibilityLabel="Add a drawing"
              accessibilityHint={
                !game ? 'Pick a game first' : isEmpty ? undefined : 'Saves what you wrote first'
              }
              disabled={saving || !game}
              onPress={() => (isEmpty && game ? openDrawing({ id: game.id }) : void save(true))}
            />
          </AddRow>
          {!game && (
            <AppText variant="small">
              {`${games.length > 0 ? 'Pick a game above' : 'Add a game first'} to ${needsGame ? 'save the photo with it' : 'draw'}.`}
            </AppText>
          )}
          <Problem text={problem} />
          <Button label="Save" disabled={saving} why={why} onPress={() => void save()} />
        </Panel>
        {thoughts.length > 0 && (
          <Panel label="No game yet" note={String(thoughts.length)}>
            <View>
              {thoughts.map((thought) => (
                <LinkRow
                  key={thought.id}
                  label={toWords(thought.text)}
                  about={describeDay(thought.createdAt, now)}
                  onPress={() => openUnfiled(thought.id)}
                />
              ))}
            </View>
          </Panel>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  title: { flexGrow: 1, flexShrink: 1 },
});
