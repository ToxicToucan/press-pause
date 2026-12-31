/** The sheet itself: paper, ink and the hand on it. It fills the room it is given. */

import { useRef, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewInstance } from 'react-native';

import type { Size } from '@/domain/pictures/picture';
import { describeSketch, type Sketch, type Stroke } from '@/domain/sketch/sketch';
import type { SheetView } from '@/domain/sketch/view';
import { useStyles, type Theme } from '@/theme';

import { Ink } from './ink';
import { PencilView } from './pencil-view';
import { useHand, type Tip } from './use-hand';
import { useWheel } from './use-wheel';

type Props = {
  sketch: Sketch;
  live: Stroke | null;
  tip: Tip;
  view: SheetView;
  onView: (view: SheetView) => void;
  /** Null until it is known. */
  box: Size | null;
  onBox: (box: Size) => void;
  fingersDraw: boolean;
  onPencil: () => void;
  /** What lies over the sheet. */
  children?: ReactNode;
};

/** The sheet itself: what is drawn on it, and what listens to fingers, the Pencil and the mouse wheel. */
export function SketchSheet(props: Props) {
  const { sketch, live, tip, view, onView, box, onBox, fingersDraw, onPencil, children } = props;
  const styles = useStyles(makeStyles);
  const area = useRef<ViewInstance>(null);
  const corner = useRef({ x: 0, y: 0 });
  const hand = useHand({ view, onView, fingersDraw, tip, onPencil, corner: () => corner.current });

  useWheel(area, view, onView);

  function measure({ nativeEvent: { layout } }: LayoutChangeEvent) {
    const { width, height } = layout;
    if (width > 0 && height > 0) onBox({ width, height });
    area.current?.measureInWindow((x, y) => {
      corner.current = { x: x || 0, y: y || 0 };
    });
  }

  return (
    <View ref={area} collapsable={false} onLayout={measure} style={styles.sheet}>
      <View
        testID="sheet"
        accessible
        accessibilityRole="image"
        accessibilityLabel={describeSketch(sketch)}
        accessibilityHint="Draw with one finger. Two fingers move the sheet"
        {...hand.touches}
        style={StyleSheet.absoluteFill}>
        <PencilView onPencil={hand.followPencil} style={StyleSheet.absoluteFill}>
          {box && (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Ink strokes={sketch.strokes} paper={sketch.paper} view={view} box={box} />
              {live && (
                // Apart from the rest, so only this one line is drawn again while the pen moves.
                <View style={StyleSheet.absoluteFill}>
                  <Ink strokes={[live]} view={view} box={box} />
                </View>
              )}
            </View>
          )}
        </PencilView>
      </View>
      {children}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    sheet: { flex: 1, overflow: 'hidden', backgroundColor: colors.box },
  });
