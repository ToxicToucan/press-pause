/** The page to draw on. Everything on it is saved each time the pen lifts, so there is nothing to lose. */

import { Stack } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/basics/errors';
import type { Size } from '@/domain/pictures/picture';
import {
  emptySketch,
  inkArea,
  papers,
  unnamedSketch,
  type PenCase,
  type SavedSketch,
} from '@/domain/sketch/sketch';
import { normalView, wholeSheet, type SheetView } from '@/domain/sketch/view';
import { useJournal } from '@/state/journal-context';
import { holdPage } from '@/state/pages-being-written';
import { useShortcut } from '@/state/shortcuts';
import type { SketchPlace } from '@/storage/sketches';
import { space, useStyles, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { CanvasBar } from '@/components/maps/canvas-bar';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Choices } from '@/components/ui/choices';
import { IconButton } from '@/components/ui/icon-button';
import { Menu } from '@/components/ui/menu';
import { SlidingText } from '@/components/ui/sliding-text';
import { SwitchRow } from '@/components/ui/switch-row';
import { useUndo } from '@/components/ui/undo';
import { Field } from '@/components/writing/field';

import { SketchSheet } from './sketch-sheet';
import { SketchTools } from './sketch-tools';
import { useSketch } from './use-sketch';
import { useTip, type SketchTool } from './use-tip';

type Props = {
  place: SketchPlace;
  /** Left out for a new one. */
  saved?: SavedSketch;
  /** What its note is called. Null while it has no name, so it can get one here. */
  noteName: string | null;
  penCase: PenCase;
  onClose: () => void;
};

/** Around the ink when a drawing opens. */
const margin = 28;

/**
 * The page to draw on. A drawing belongs to a note. When there is none, one is made with the first line, so
 * just looking leaves nothing behind.
 */
export function DrawPage({ place, saved, noteName: nameAtStart, penCase, onClose }: Props) {
  const { sketches, entries, settings } = useJournal();
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const offerUndo = useUndo();
  const its = useRef<{ id: string; entryId: string } | null>(saved ?? null);
  // It gets a name here or it had one, and the box to type it in never goes away in between.
  const [noteName] = useState(nameAtStart);
  const name = useRef('');
  /** What its note is called by now, when it had no name. */
  const named = useRef(unnamedSketch);
  // Every line is saved as soon as it is drawn.
  const sketch = useSketch(saved?.sketch ?? { ...emptySketch, paper: penCase.paper }, async (next) => {
    if (its.current) return sketches.draw(its.current.id, next);
    // Looking at an empty sheet leaves nothing in the journal.
    if (next.strokes.length > 0) its.current = await sketches.start(place, next);
  });
  const { strokes, paper } = sketch.sketch;

  const [hand, setHand] = useState(penCase);
  const keepHand = (part: Partial<PenCase>) => {
    const next = { ...hand, ...part };
    setHand(next);
    // It is only which pen was last in hand, so nothing is said when it isn't kept.
    settings.setQuietly('pen', JSON.stringify(next)).catch(() => undefined);
  };
  const [tool, setTool] = useState<SketchTool>(penCase.pen.tool);
  const [asks, setAsks] = useState(false);

  const [box, setBox] = useState<Size | null>(null);
  const [moved, setView] = useState<SheetView | null>(null);
  // Until it is moved, it shows all of what was there when it opened.
  const [ink] = useState(() => inkArea(sketch.sketch));
  const view = moved ?? (box ? wholeSheet(ink, box, margin) : normalView);
  const { live, tip } = useTip(sketch, tool, hand.pen, view.zoom);

  const area = inkArea(sketch.sketch);
  // True when some of the drawing is out of sight. Then a button offers to show all of it.
  const isOut =
    area !== null &&
    box !== null &&
    (area.x < view.x - 1 ||
      area.y < view.y - 1 ||
      area.x + area.width > view.x + box.width / view.zoom + 1 ||
      area.y + area.height > view.y + box.height / view.zoom + 1);

  // Nothing from another device comes in under the pen.
  useEffect(() => holdPage(`draw/${place.gameId}`), [place.gameId]);
  const finish = useEffectEvent(async () => {
    await sketch.settled();
    if (!its.current) return;
    await sketches.finish(its.current.id, {
      name: name.current,
      isNew: !saved,
      isOwnNote: place.entryId === null,
      was: named.current,
    });
  });
  // iOS can close the app while the player is in another one, and then the page never says that it is done.
  const leave = useEffectEvent(async () => {
    await sketch.settled();
    if (its.current) named.current = await sketches.name(its.current.id, named.current, name.current);
  });
  useEffect(() => {
    const away = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void leave().catch(() => undefined);
    });
    return () => away.remove();
  }, []);
  // However the page closes, the pages behind it hear of the drawing.
  useEffect(() => () => void finish().catch(() => undefined), []);

  const close = async () => {
    // Stays open when the last line isn't in the journal, and says why.
    if (await sketch.settled()) onClose();
  };
  useShortcut('back', () => void close());
  useShortcut('undo', sketch.undo ? () => sketch.undo?.() : null);
  const remove = async () => {
    await sketch.settled();
    const gone = its.current;
    if (gone) {
      const note = await entries.reveal(gone.entryId);
      const others = (await sketches.reveal(gone.entryId)).length > 1;
      // A note that is only this drawing goes along.
      const isAll = note?.text === named.current && noteName === null && !note.details && !others;
      const [from, id] = isAll ? ([entries, gone.entryId] as const) : ([sketches, gone.id] as const);
      await from.remove(id);
      offerUndo('Deleted the drawing', () => from.restore(id));
    }
    onClose();
  };

  return (
    <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* A line that starts at the edge must not go back. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <CanvasBar
        title={
          noteName !== null ? (
            <SlidingText variant="cardTitle">{noteName}</SlidingText>
          ) : (
            <View style={styles.name}>
              <Field
                label="Name of the drawing"
                hideLabel
                placeholder="Name it"
                autoCapitalize="sentences"
                autoCorrect
                defaultValue=""
                onChangeText={(text) => {
                  name.current = text;
                }}
              />
            </View>
          )
        }
        onBack={() => void close()}>
        <IconButton icon="undo" label="Undo" disabled={!sketch.undo} onPress={() => sketch.undo?.()} />
        <IconButton icon="redo" label="Redo" disabled={!sketch.redo} onPress={() => sketch.redo?.()} />
        <Button label="Done" small onPress={() => void close()} />
      </CanvasBar>
      <SketchSheet
        sketch={sketch.sketch}
        live={live}
        tip={tip}
        view={view}
        onView={setView}
        box={box}
        onBox={setBox}
        fingersDraw={!hand.hasPencil || hand.fingersDraw}
        onPencil={() => !hand.hasPencil && keepHand({ hasPencil: true })}>
        {strokes.length === 0 && !live && (
          // The sheet is as light or dark as a window, whatever the page behind it is.
          <InsideWindow value={true}>
            <View pointerEvents="none" style={styles.hint}>
              <AppText tone="textMuted" style={styles.middle}>
                Draw here with a finger or a pencil.
              </AppText>
              <AppText tone="textMuted" style={styles.middle}>
                Hold still at the end of a line, a circle or a box to make it neat.
              </AppText>
              <AppText tone="textMuted" style={styles.middle}>
                Two fingers move and zoom. The sheet never ends.
              </AppText>
            </View>
          </InsideWindow>
        )}
        {isOut && !live && (
          <View style={styles.whole}>
            <Button
              label="Show all"
              kind="quiet"
              small
              onPress={() => box && setView(wholeSheet(area, box, margin))}
            />
          </View>
        )}
      </SketchSheet>
      <SketchTools
        tool={tool}
        onTool={(next) => {
          setTool(next);
          if (next !== 'erase') keepHand({ pen: { ...hand.pen, tool: next } });
        }}
        pen={hand.pen}
        onPen={(pen) => keepHand({ pen })}
        onEraseAll={strokes.length > 0 ? () => sketch.change({ ...sketch.sketch, strokes: [] }) : null}
        onOptions={() => setAsks(true)}
        problem={
          sketch.problem === null
            ? null
            : sketch.problem instanceof ValidationError
              ? sketch.problem.message
              : 'That didn’t save. Tap Done to try again.'
        }
      />
      {asks && (
        <Menu
          title="Drawing"
          closeLabel="Close"
          onClose={() => setAsks(false)}
          items={[{ label: 'Delete drawing', onPress: () => void remove() }]}>
          <Choices
            label="Paper"
            options={papers}
            value={paper}
            onChange={(next) => {
              if (!next) return;
              sketch.change({ ...sketch.sketch, paper: next });
              keepHand({ paper: next });
            }}
          />
          {hand.hasPencil && (
            <SwitchRow
              label="Fingers draw too"
              hint="When it is off, only your pencil draws, and a finger moves the sheet."
              on={hand.fingersDraw}
              onChange={(fingersDraw) => keepHand({ fingersDraw })}
            />
          )}
        </Menu>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    // Beside the clock on iPhone Duo it shares its row with the buttons, and takes what they leave.
    name: { flexGrow: 1, flexShrink: 1 },
    hint: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: '30%',
      gap: space.md,
      paddingHorizontal: space.xl,
    },
    // The paper stays out of the words.
    middle: { textAlign: 'center', alignSelf: 'center', backgroundColor: colors.box },
    whole: { position: 'absolute', right: space.md, top: space.md },
  });
