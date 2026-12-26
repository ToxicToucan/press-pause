import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FilingRows, toFiling, type Filing } from '@/components/filing-rows';
import { Problem, useSave } from '@/components/form-screen';
import { LinkRow } from '@/components/link-row';
import { Menu } from '@/components/menu';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/dates';
import { blankEntry } from '@/domain/entry';
import { fileAs, filedIn } from '@/domain/memo';
import { useDraft } from '@/state/drafts';
import { useGames, useInbox, useJournal } from '@/state/journal-provider';
import { space } from '@/theme';
import { useScreenInsets } from '@/theme/layout';
import type { Thought } from '@/storage/inbox';

type NoteDraft = Filing & { text: string };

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
  const [picked, setPicked] = useState<Thought | null>(null);
  const keys = useKeys();
  const { height, fontScale } = useWindowDimensions();
  const { top } = useScreenInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (keys !== null) scroller.current?.scrollTo({ y: 0, animated: false });
  }, [keys]);
  if (!thoughts || draft.saved === undefined) return <Screen />;
  return (
    <Screen scroller={scroller}>
      {keys === null && <AppText variant="screenTitle">{mainTabs.inbox}</AppText>}
      <View
        style={
          keys === null
            ? { flexGrow: 1 }
            : // Save stays above the keys, and the line being written with it.
              { height: Math.max(leastHeight * fontScale, height - keys - top - space.md - space.sm) }
        }>
        <NewNote
          isShort={keys !== null}
          start={toNoteDraft(draft.saved)}
          onDraft={draft.keep}
          onSaved={draft.clear}
        />
      </View>
      {thoughts.length > 0 && (
        <Panel label="No game yet" note={String(thoughts.length)}>
          <View>
            {thoughts.map((thought) => (
              <LinkRow
                key={thought.id}
                label={thought.text}
                about={describeDay(thought.createdAt)}
                onPress={() => setPicked(thought)}
              />
            ))}
          </View>
        </Panel>
      )}
      {/* What is below can still be scrolled to. */}
      {keys !== null && <View style={{ height: keys }} />}
      {picked && <ThoughtMenu thought={picked} onClose={() => setPicked(null)} />}
    </Screen>
  );
}

type NewProps = {
  /** The keys are up. */
  isShort: boolean;
  start: NoteDraft;
  onDraft: (draft: NoteDraft) => void;
  onSaved: () => Promise<void>;
};

function NewNote({ isShort, start, onDraft, onSaved }: NewProps) {
  const { inbox, entries, ownTabs } = useJournal();
  const games = useGames() ?? [];
  const offerUndo = useUndo();
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  // This page is never closed, so each visit puts the picked game and category in front again.
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => setVisit((count) => count + 1), []));
  const filing = toFiling(draft, games);

  function change(part: Partial<NoteDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  const save = () =>
    run(async () => {
      const { text } = draft;
      const game = games.find(({ id }) => id === filing.gameId);
      let undo: () => Promise<unknown>;
      let where: string;
      if (game) {
        const own = await ownTabs.list(game.id);
        const { id } = await entries.add({
          ...blankEntry,
          ...fileAs(filing.category, own),
          gameId: game.id,
          text,
        });
        undo = () => entries.remove(id);
        where = `${game.title}, ${filedIn(filing.category, own)}`;
      } else {
        const id = await inbox.add(text);
        undo = () => inbox.remove(id);
        where = mainTabs.inbox;
      }
      // The next note is often about the same game.
      setDraft({ ...blank, ...filing });
      await onSaved();
      offerUndo(`Saved to ${where}`, undo);
    });

  return (
    <Panel main label="Write it down">
      <Field
        label="Note"
        hideLabel
        autoCorrect
        autoCapitalize="sentences"
        lines={isShort ? 3 : 7}
        fills
        gameId={filing.gameId ?? undefined}
        placeholder="Anything. A game can wait."
        value={draft.text}
        onChangeText={(text) => change({ text })}
      />
      <FilingRows key={visit} filing={filing} onChange={change} />
      <Problem text={problem} />
      <Button label="Save" disabled={saving || !draft.text.trim()} onPress={() => void save()} />
    </Panel>
  );
}

/** Finds a game for something that has none yet, or deletes it. */
function ThoughtMenu({ thought, onClose }: { thought: Thought; onClose: () => void }) {
  const { inbox, ownTabs } = useJournal();
  const games = useGames() ?? [];
  const offerUndo = useUndo();
  const [filing, setFiling] = useState<Filing>({ gameId: null, category: 'note' });
  const { saving, problem, run } = useSave();
  const game = games.find(({ id }) => id === filing.gameId);
  return (
    <Menu title="Move to a game" onClose={onClose}>
      <AppText numberOfLines={6}>{thought.text}</AppText>
      <FilingRows filing={filing} onChange={(part) => setFiling({ ...filing, ...part })} mustPick />
      <Problem text={problem} />
      <Button
        label="Move"
        disabled={saving || !game}
        onPress={() =>
          void run(async () => {
            if (!game) return;
            const own = await ownTabs.list(game.id);
            const entryId = await inbox.move(thought.id, game.id, fileAs(filing.category, own));
            offerUndo(`Moved to ${game.title}, ${filedIn(filing.category, own)}`, () =>
              inbox.undoMove(thought.id, entryId),
            );
            onClose();
          })
        }
      />
      <Button
        label="Delete"
        kind="quiet"
        disabled={saving}
        accessibilityLabel={`Delete: ${thought.text}`}
        onPress={() =>
          void run(async () => {
            await inbox.remove(thought.id);
            offerUndo('Deleted', () => inbox.restore(thought.id));
            onClose();
          })
        }
      />
    </Menu>
  );
}
