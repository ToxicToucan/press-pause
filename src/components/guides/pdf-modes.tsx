/** What is under the pages of a PDF while the player makes a note of something, or listens to it. */

import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { ReadingHelp } from '@/components/read/reading';
import { SmallControls } from '@/components/listen/read-aloud';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import type { Box } from '@/domain/files/pdf-columns';
import { borderWidth, space } from '@/theme';
import { paperLight } from '@/theme/paper';

import type { useListening } from './use-listening';
import type { useMarks } from './use-marks';

type MarkProps = {
  marks: ReturnType<typeof useMarks>;
  /** The page in view. */
  page: number;
  problem: string | null;
  isBusy: boolean;
  onDone: () => void;
};

/** Picking what goes into the note. */
export function MarkTools({ marks, page, problem, isBusy, onDone }: MarkProps) {
  const { draws, count, hint } = marks;
  const words = draws
    ? 'Drag over the part you want. It becomes a picture in your note.'
    : 'Tap sentences, draw a box around a picture, or take the whole page.';
  return (
    <View style={styles.tools}>
      <AppText variant="small" accessibilityLiveRegion="polite">
        {problem ?? hint ?? words}
      </AppText>
      <View style={styles.row}>
        <Button label={draws ? 'Back to tapping' : 'Draw a box'} kind="quiet" small onPress={marks.draw} />
        {!draws && (
          <Button label={`All of page ${page}`} kind="quiet" small onPress={() => marks.addPage(page)} />
        )}
      </View>
      <View style={styles.row}>
        <Button label="Cancel" kind="quiet" onPress={marks.close} />
        <Button
          label={count > 1 ? `Make a note of ${count}` : 'Make a note'}
          disabled={count === 0 || isBusy}
          onPress={onDone}
        />
      </View>
    </View>
  );
}

/** Lies over the pages while a box is drawn, so they don't scroll. */
export function DrawBox({ onDrawn }: { onDrawn: (box: Box) => void }) {
  const [box, setBox] = useState<Box | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const size = useRef({ width: 1, height: 1 });
  const boxTo = ({ nativeEvent: { locationX, locationY } }: GestureResponderEvent): Box => {
    const { x, y } = start.current;
    return {
      x: Math.min(x, locationX),
      y: Math.min(y, locationY),
      w: Math.abs(locationX - x),
      h: Math.abs(locationY - y),
    };
  };
  return (
    <View
      accessibilityLabel="Draw a box here"
      onLayout={({ nativeEvent }) => {
        size.current = nativeEvent.layout;
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={({ nativeEvent }) => {
        start.current = { x: nativeEvent.locationX, y: nativeEvent.locationY };
      }}
      onResponderMove={(event) => setBox(boxTo(event))}
      onResponderRelease={(event) => {
        setBox(null);
        const { x, y, w, h } = boxTo(event);
        const { width, height } = size.current;
        onDrawn({ x: x / width, y: y / height, w: w / width, h: h / height });
      }}
      onResponderTerminate={() => setBox(null)}
      style={StyleSheet.absoluteFill}>
      {box && (
        <View
          pointerEvents="none"
          style={[styles.box, { left: box.x, top: box.y, width: box.w, height: box.h }]}
        />
      )}
    </View>
  );
}

type Listening = ReturnType<typeof useListening>;

/** Tapping the columns in the order they are read. */
export function ColumnTools({ choosing }: { choosing: NonNullable<Listening['choosing']> }) {
  const { count, guess, clear, listen, close } = choosing;
  return (
    <View style={styles.tools}>
      <AppText variant="small">
        Tap the columns in the order you want to hear them. What has no number is skipped.
      </AppText>
      <View style={styles.row}>
        <Button label="Guess for me" kind="quiet" small onPress={guess} />
        {count > 0 && <Button label="Clear" kind="quiet" small onPress={clear} />}
      </View>
      <View style={styles.row}>
        <Button label="Cancel" kind="quiet" onPress={close} />
        <Button label="Listen" disabled={count === 0} onPress={listen} />
      </View>
    </View>
  );
}

/** The buttons while it reads, and the way back to the voice after the player scrolled away. */
export function VoiceTools({ listening }: { listening: Listening }) {
  const { reader, follows, follow, reorder } = listening;
  return (
    <View style={styles.tools}>
      <ReadingHelp reader={reader} />
      <SmallControls reader={reader} />
      {(!follows || reorder) && (
        <View style={styles.row}>
          {!follows && <Button label="Go to the voice" small onPress={follow} />}
          {reorder && <Button label="Order of columns" kind="quiet" small onPress={reorder} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tools: { gap: space.sm, alignItems: 'center', paddingHorizontal: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  box: {
    position: 'absolute',
    borderWidth: borderWidth * 2,
    borderColor: paperLight.edge,
    backgroundColor: paperLight.pick,
  },
});
