import { useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';

import { fromParts, moveBox, movesFor, placeBox, toParts, type Part } from '@/domain/boxes';
import { gameNotes } from '@/domain/notepad';
import { useBoxOrder, useJournal, useRuns } from '@/state/journal-provider';
import { space } from '@/theme';
import { useLayout, useScreenInsets } from '@/theme/layout';

import { AppText } from './app-text';
import { useArranging } from './arrange';
import { Box } from './box';
import { Button } from './button';
import { Field } from './field';
import { FindsTab } from './finds-tab';
import { Panel } from './panel';
import { StartMark } from './pause-mark';
import { useUndo } from './undo';
import { openRead } from './world-links';

/** The boxes of the Notes tab, in the order they start in. */
const boxes = { pad: gameNotes, misc: 'Misc' } as const;
type NoteBox = keyof typeof boxes;
const boxIds = Object.keys(boxes) as NoteBox[];

/** Tabs in a row stay on top of the page as it moves up. */
const tabRowHeight = 60;

/**
 * While the keys are up, the box takes exactly the room above them, so the line being written always
 * shows. `onScrollBy` moves the page up by that much. Without it the box stays where it is.
 */
function useRoomAboveKeys(onScrollBy?: (distance: number) => void) {
  const box = useRef<TextInputInstance>(null);
  const isWriting = useRef(false);
  const [keys, setKeys] = useState<{ room: number; height: number } | null>(null);
  const { inClockStrip } = useLayout();
  const top = useScreenInsets().top + space.sm + (inClockStrip ? 0 : tabRowHeight);
  const scrolls = onScrollBy !== undefined;
  const scrollBy = useRef(onScrollBy);
  useEffect(() => {
    scrollBy.current = onScrollBy;
  });

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      if (!isWriting.current) return;
      const makeRoom = (from: number) => {
        const room = Math.max(120, endCoordinates.screenY - from - space.sm);
        setKeys({ room, height: endCoordinates.height });
      };
      if (scrolls) makeRoom(top);
      else box.current?.measureInWindow((_x, y) => makeRoom(y));
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeys(null));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [top, scrolls]);

  // The page can only move this far once the room below the box is there.
  const isUp = keys !== null;
  useEffect(() => {
    if (!isUp) return;
    const next = requestAnimationFrame(() =>
      box.current?.measureInWindow((_x, y) => scrollBy.current?.(y - top)),
    );
    return () => cancelAnimationFrame(next);
  }, [isUp, top]);

  const [focus] = useState(() => ({
    onFocus: () => {
      isWriting.current = true;
    },
    onBlur: () => {
      isWriting.current = false;
    },
  }));
  return { box, focus, keys };
}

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

  useEffect(() => {
    if (!isOpen) return;
    let stopped = false;
    // Reads wait for the writes before them, so this always finds the last letter.
    games.findNotes(gameId).then(
      (saved) => !stopped && setText(saved),
      () => !stopped && setProblem('read'),
    );
    return () => {
      stopped = true;
    };
  }, [games, gameId, isOpen]);

  function write(next: string) {
    setText(next);
    const turn = ++latest.current;
    games.setNotes(gameId, next).then(
      () => turn === latest.current && setProblem(null),
      () => turn === latest.current && setProblem('save'),
    );
  }
  return { text, problem, write };
}

type PadProps = { gameId: string; pad: Notepad; onScrollBy?: (distance: number) => void };

/** A page to write on, with nothing to fill in. */
function NotepadBox({ gameId, pad: { text, problem, write }, onScrollBy }: PadProps) {
  const { box, focus, keys } = useRoomAboveKeys(onScrollBy);
  const runs = useRuns(gameId);
  return (
    <>
      <Panel main label={boxes.pad} fills={keys ? false : undefined}>
        {problem === 'read' && <AppText tone="danger">These notes can&apos;t be read right now.</AppText>}
        {problem === 'save' && (
          <AppText tone="danger" accessibilityLiveRegion="polite">
            That didn&apos;t save. It tries again when you type.
          </AppText>
        )}
        {text !== undefined && (
          <Field
            ref={box}
            {...focus}
            label="Notes"
            hideLabel
            lines={6}
            height={keys?.room}
            fills
            autoCorrect
            autoCapitalize="sentences"
            placeholder="Write anything."
            value={text}
            onChangeText={write}
            gameId={gameId}
          />
        )}
        {text?.trim() && !keys && (
          <Button
            label="Listen"
            kind="quiet"
            small
            icon={(color) => <StartMark height={16} color={color} />}
            accessibilityLabel="Listen to the game notes"
            onPress={() => openRead({ id: gameId, about: 'notepad', play: 'yes' })}
          />
        )}
        <AppText variant="small">
          {runs && runs.length > 1
            ? 'Saved as you type. This page is the same in every playthrough.'
            : 'Saved as you type.'}
        </AppText>
      </Panel>
      {keys && onScrollBy && <View style={{ height: keys.height }} />}
    </>
  );
}

type Props = {
  gameId: string;
  /** The tab is the one that shows. */
  isOpen: boolean;
  closed: string[];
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
        <NotepadBox
          gameId={gameId}
          pad={pad}
          onScrollBy={
            isFull
              ? undefined
              : (distance) => scroller.current?.scrollTo({ y: place() + distance, animated: true })
          }
        />
      ) : (
        <FindsTab gameId={gameId} group={null} />
      )}
    </Box>
  );
  return { arranger, full, setFull, box, order };
}
