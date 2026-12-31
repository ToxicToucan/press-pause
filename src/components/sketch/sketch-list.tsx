/** The drawings of a note: small beside it in a list, and large on its own page. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Entry } from '@/domain/journal/entry';
import { describeSketch } from '@/domain/sketch/sketch';
import { previewSize } from '@/domain/sketch/view';
import { useNoteSketches, useSketches } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { openDrawing } from '@/components/journal/game-routes';
import { Panel } from '@/components/page/panel';
import { Button } from '@/components/ui/button';

import { SketchPicture } from './ink';

const sketchesOf = (all: ReturnType<typeof useSketches>, { id }: Pick<Entry, 'id'>) =>
  all?.filter(({ entryId }) => entryId === id) ?? [];

/** How many drawings a note has. Those of a note with something hidden don't count. */
export const useSketchCount = (entry: Entry) => sketchesOf(useSketches(entry.gameId), entry).length;

/** The first drawing of a note, at the end of its row. */
export function RowSketch({ entry }: { entry: Entry }) {
  const styles = useStyles(makeStyles);
  const [first] = sketchesOf(useSketches(entry.gameId), entry);
  if (!first) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open the drawing: ${describeSketch(first.sketch)}`}
      onPress={() => openDrawing({ id: entry.gameId, sketch: first.id })}
      style={({ pressed }) => [styles.small, pressed && styles.pressed]}>
      <SketchPicture sketch={first.sketch} size={previewSize} style={styles.sheet} />
    </Pressable>
  );
}

/** How high a drawing is on the page of its note. */
const height = 220;

/** Every drawing of a note, and the way to one more. Only a button while there are none. */
export function SketchList({ gameId, entryId }: { gameId: string; entryId: string }) {
  const styles = useStyles(makeStyles);
  const sketches = useNoteSketches(entryId);
  const [width, setWidth] = useState(0);
  if (!sketches) return null;
  const add = (
    <Button
      label={sketches.length > 0 ? '+ Drawing' : 'Add a drawing'}
      kind="quiet"
      onPress={() => openDrawing({ id: gameId, entry: entryId })}
    />
  );
  // The box only appears with the first drawing. Until then there is just the button.
  if (sketches.length === 0) return add;
  return (
    <Panel label="Drawings" note={sketches.length > 1 ? String(sketches.length) : undefined}>
      <View
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{ gap: space.md, minHeight: height }}>
        {width > 0 &&
          sketches.map(({ id, sketch }, index) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`${describeSketch(sketch)}${sketches.length > 1 ? `, ${index + 1} of ${sketches.length}` : ''}`}
              accessibilityHint="Opens it to go on drawing"
              onPress={() => openDrawing({ id: gameId, sketch: id })}
              style={({ pressed }) => pressed && styles.pressed}>
              <SketchPicture
                sketch={sketch}
                size={{ width: width - borderWidth * 2, height }}
                margin={12}
                style={styles.sheet}
              />
            </Pressable>
          ))}
      </View>
      {add}
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    sheet: { borderWidth, borderColor: colors.line, backgroundColor: colors.box },
    small: { alignSelf: 'center', paddingVertical: space.sm, paddingLeft: space.sm },
    pressed: { opacity: 0.6 },
  });
