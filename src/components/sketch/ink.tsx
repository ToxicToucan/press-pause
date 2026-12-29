/** Drawn lines on the screen, and a whole drawing as a picture. */

import { memo, useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { smoothPath } from '@/domain/basics/lines';
import type { Size } from '@/domain/pictures/picture';
import {
  describeSketch,
  inkArea,
  inOrder,
  paperStep,
  type Paper,
  type Sketch,
  type Stroke,
} from '@/domain/sketch/sketch';
import { wholeSheet, type SheetView } from '@/domain/sketch/view';
import { useTheme } from '@/theme';
import { inksOn, markerOpacity, type InkColors } from '@/theme/sketch-ink';

export function useInks(): InkColors {
  const { colors } = useTheme();
  return useMemo(() => inksOn(colors), [colors]);
}

type LineProps = { stroke: Stroke; inks: InkColors };

/** One line. It is only worked out again when the line itself changes. */
export const InkLine = memo(function InkLine({ stroke, inks }: LineProps) {
  const d = useMemo(() => smoothPath(stroke.points), [stroke.points]);
  return (
    <Path
      d={d}
      fill="none"
      stroke={inks[stroke.ink]}
      strokeWidth={stroke.width}
      strokeOpacity={stroke.marker ? markerOpacity : 1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
});

const InkLines = memo(function InkLines({ strokes, inks }: { strokes: Stroke[]; inks: InkColors }) {
  // Nothing about a line says which one it is, and they only change at the end or by rubbing out.
  return inOrder(strokes).map((stroke, index) => <InkLine key={index} stroke={stroke} inks={inks} />);
});

const mod = (value: number, by: number) => ((value % by) + by) % by;

/** Dots or lines, only where the sheet is in sight. A dot is a dash of no length with a round end. */
export function PaperMarks({ paper, view, box }: { paper: Paper; view: SheetView; box: Size }) {
  const { colors } = useTheme();
  if (paper === 'plain') return null;
  // Far away they would run together.
  const step = paperStep * (view.zoom < 0.5 ? 4 : 1) * view.zoom;
  const [left, top] = [-mod(view.x * view.zoom, step), -mod(view.y * view.zoom, step)];
  const from = paper === 'dots' ? left : 0;
  let d = '';
  for (let y = top; y <= box.height; y += step) d += `M${from.toFixed(1)} ${y.toFixed(1)}H${box.width}`;
  return (
    <Path
      d={d}
      stroke={colors.textMuted}
      strokeOpacity={paper === 'dots' ? 0.6 : 0.35}
      strokeWidth={paper === 'dots' ? 2 : 1}
      strokeLinecap={paper === 'dots' ? 'round' : 'butt'}
      strokeDasharray={paper === 'dots' ? [0.01, step - 0.01] : undefined}
    />
  );
}

type InkProps = { strokes: Stroke[]; view: SheetView; box: Size; paper?: Paper };

/** Lines as they are seen from here. */
export function Ink({ strokes, view, box, paper }: InkProps) {
  const inks = useInks();
  return (
    <Svg width={box.width} height={box.height}>
      {paper && <PaperMarks paper={paper} view={view} box={box} />}
      <G transform={`scale(${view.zoom}) translate(${-view.x} ${-view.y})`}>
        <InkLines strokes={strokes} inks={inks} />
      </G>
    </Svg>
  );
}

/** All of a drawing, as large as it fits. */
export function SketchPicture({
  sketch,
  size,
  margin = 6,
  label = describeSketch(sketch),
  style,
}: {
  sketch: Sketch;
  size: Size;
  margin?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const view = useMemo(
    () => wholeSheet(inkArea(sketch), size, margin),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sketch, size.width, size.height, margin],
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={style}>
      <Ink strokes={sketch.strokes} view={view} box={size} />
    </View>
  );
}
