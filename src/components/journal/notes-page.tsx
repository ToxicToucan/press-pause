/** The Notes tab of a game, with its page of free writing. */

import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { fromParts, moveBox, movesFor, placeBox, toParts, type Part } from '@/domain/basics/boxes';
import { general } from '@/domain/journal/note-categories';
import { gameNotes, pageKey } from '@/domain/writing/notepad';
import { useJournal } from '@/state/journal-context';
import { useBoxOrder } from '@/state/preferences';
import { useRuns } from '@/state/records';
import { noteLetter, useArrivals } from '@/state/pages-being-written';
import { AppText } from '@/components/ui/app-text';
import { useArranging } from '@/components/touch/arrange';
import { Box } from '@/components/page/box';
import { Field } from '@/components/writing/field';
import { Panel } from '@/components/page/panel';
import { ListenButton } from '@/components/listen/read-aloud';
import { useUndo } from '@/components/ui/undo';

import { CategoryTab } from './category-tab';
import { openRead } from './game-routes';

/** The boxes of the Notes tab, in the order they start in. */
const boxes = { pad: gameNotes, misc: general } as const;
type NoteBox = keyof typeof boxes;
const boxIds = Object.keys(boxes) as NoteBox[];

type Notepad = {
  text: string | undefined;
  problem: 'read' | 'save' | null;
  write: (next: string) => void;
};

/** The free page of a game. Every letter is saved, so there is no Save button. */
function useNotepad(gameId: string, isOpen: boolean): Notepad {
  const { games } = useJournal();
  const [text, setText] = useState<string>();
  const [problem, setProblem] = useState<Notepad['problem']>(null);
  /** The newest writing is the one that counts, whichever answer comes last. */
  const latest = useRef(0);

  const arrivals = useArrivals(pageKey({ kind: 'notes', id: gameId }));

  // Notepad mode, Obsidian or another device can have changed them meanwhile.
  useFocusEffect(
    useCallback(() => {
      if (!isOpen || arrivals < 0) return;
      let stopped = false;
      const turn = latest.current;
      // Reads wait for the writes before them. What is typed before the answer comes is newer than it.
      games.findNotes(gameId).then(
        (saved) => !stopped && turn === latest.current && setText(saved),
        () => !stopped && setProblem('read'),
      );
      return () => {
        stopped = true;
      };
    }, [games, gameId, isOpen, arrivals]),
  );

  function write(next: string) {
    noteLetter();
    setText(next);
    const turn = ++latest.current;
    games.setNotes(gameId, next).then(
      () => turn === latest.current && setProblem(null),
      () => turn === latest.current && setProblem('save'),
    );
  }
  return { text, problem, write };
}

type PadProps = { gameId: string; pad: Notepad };

/** A page to write on, with nothing to fill in. */
function NotepadBox({ gameId, pad: { text, problem, write } }: PadProps) {
  const runs = useRuns(gameId);
  return (
    <Panel main label={boxes.pad}>
      {problem === 'read' && <AppText tone="danger">These notes can&apos;t be read right now.</AppText>}
      {problem === 'save' && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t save. It tries again when you type.
        </AppText>
      )}
      {text !== undefined && (
        <Field
          label="Notes"
          hideLabel
          lines={6}
          fills
          autoCorrect
          autoCapitalize="sentences"
          placeholder="Write anything."
          value={text}
          onChangeText={write}
          gameId={gameId}
          page={{ kind: 'notes', id: gameId }}
          savesItself
        />
      )}
      {text?.trim() && (
        <ListenButton
          about="the game notes"
          onPress={() => openRead({ id: gameId, about: 'notepad', play: 'yes' })}
        />
      )}
      <AppText variant="small">
        {runs && runs.length > 1
          ? 'Saved as you type. This page is the same in every playthrough.'
          : 'Saved as you type.'}
      </AppText>
    </Panel>
  );
}

type Props = {
  gameId: string;
  /** The tab is the one that shows. */
  isOpen: boolean;
  closed: readonly string[];
  scroller: RefObject<ScrollViewInstance | null>;
  place: () => number;
};

/** The Notes tab: two boxes that work like the ones of the Journal tab, without a way to hide them. */
export function useNotesTab({ gameId, isOpen, closed, scroller, place }: Props) {
  const { settings } = useJournal();
  const offer = useUndo();
  const saved = useBoxOrder('noteBoxes');
  const pad = useNotepad(gameId, isOpen);
  const [full, setFull] = useState<NoteBox | null>(null);
  // The boxes on this tab can be moved, like those of the whole game page, and the order is kept for all
  // games.
  const parts = toParts(saved ?? null, boxIds);
  const order = parts.map(({ id }) => id);
  const arrange = (next: Part[]) => settings.set('noteBoxes', fromParts(next));
  const arranger = useArranging({
    scroller,
    place,
    order: fromParts(parts),
    onDrop: (part, spot) => {
      const next = placeBox(parts, part, spot);
      if (next === parts) return false;
      const save = () => arrange(next);
      save().then(
        () => offer(`Moved ${boxes[part as NoteBox]}`, () => arrange(parts)),
        () => offer("That didn't save", save, 'Try again'),
      );
      return true;
    },
  });
  // Makes one of the boxes, in its place on the page or filling the screen.
  const box = (part: NoteBox, isFull = false) => (
    <Box
      key={part}
      id={`notes.${part}`}
      part={part}
      arranger={arranger}
      closed={closed}
      moves={movesFor(part, order)}
      onMove={(to) => arrange(moveBox(parts, part, to, order))}
      isHidden={false}
      isFull={isFull}
      onFull={(next) => setFull(next ? part : null)}>
      {part === 'pad' ? (
        <NotepadBox gameId={gameId} pad={pad} />
      ) : (
        <CategoryTab gameId={gameId} group={null} />
      )}
    </Box>
  );
  return { arranger, full, setFull, box, order };
}
