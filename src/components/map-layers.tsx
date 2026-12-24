import { memo, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { floorPlan, penLine, type Drawing, type Grid } from '@/domain/drawing';
import { fogShape, type Fog } from '@/domain/fog';
import type { MapLayout } from '@/domain/map';
import type { Size } from '@/domain/picture';
import { useTheme } from '@/theme';

/** Red like a marker, which shows on nearly every picture. The dark line under it helps on red ones. */
const ink = { line: '#ff4d4d', under: '#2a0d0d' };

/** Squares of the grid to points of the screen. */
const toScreen = ({ across, down }: Grid, { left, top, width, height }: MapLayout) =>
  `translate(${left} ${top}) scale(${width / across} ${height / down})`;

const Drawn = memo(function Drawn({ drawing, isSheet }: { drawing: Drawing; isSheet: boolean }) {
  const { colors } = useTheme();
  const { floor, walls } = useMemo(() => floorPlan(drawing.shapes), [drawing]);
  const pens = drawing.shapes.filter((shape) => shape.kind === 'pen');
  return (
    <>
      <Path d={floor} fill={colors.accent} fillOpacity={isSheet ? 0.25 : 0.45} />
      <Path d={walls} stroke={colors.accent} strokeWidth={0.25} strokeLinecap="square" fill="none" />
      {pens.map((pen, i) => {
        const line = penLine(pen, drawing);
        return (
          <G key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <Path d={line} stroke={ink.under} strokeOpacity={0.5} strokeWidth={0.5} />
            <Path d={line} stroke={ink.line} strokeWidth={0.32} />
          </G>
        );
      })}
    </>
  );
});

/** The dots that rooms and paths snap to. */
const Dots = memo(function Dots({ across, down }: Grid) {
  const { colors } = useTheme();
  const path = useMemo(() => {
    let dots = '';
    for (let y = 0; y <= down; y++)
      for (let x = 0; x <= across; x++) dots += `M${x - 0.06} ${y - 0.06}h.12v.12h-.12z`;
    return dots;
  }, [across, down]);
  return <Path d={path} fill={colors.textMuted} fillOpacity={0.7} />;
});

const Fogged = memo(function Fogged({ fog }: { fog: Fog }) {
  const { colors } = useTheme();
  const { dark, light } = useMemo(() => fogShape(fog), [fog]);
  return (
    <>
      <Path d={dark} fill={colors.surfaceRaised} />
      {/* Darker than paper in a light theme, and lighter than it in a dark one. */}
      <Path d={dark} fill={colors.textMuted} fillOpacity={0.3} />
      <Path d={light} fill={colors.textMuted} fillOpacity={0.16} />
    </>
  );
});

type Props = {
  /** The part of the screen the map is in. */
  box: Size;
  layout: MapLayout;
  /** There is no picture under it. */
  isSheet: boolean;
  drawing: Drawing | null;
  fog: Fog | null;
  /** Shows the squares while something is drawn. What is drawn then lies over the fog, to see it. */
  grid?: Grid;
};

/**
 * What lies on a map: rooms, lines and fog. It is as large as the screen, never as the map, and
 * drawn again as the map moves. That keeps it sharp close up without a huge picture in memory.
 */
export function MapLayers({ box, layout, isSheet, drawing, fog, grid }: Props) {
  const { colors } = useTheme();
  const drawn = drawing && (
    <G transform={toScreen(drawing, layout)}>
      <Drawn drawing={drawing} isSheet={isSheet} />
    </G>
  );
  if (!isSheet && !drawing && !fog && !grid) return null;
  return (
    <Svg width={box.width} height={box.height} style={StyleSheet.absoluteFill}>
      {isSheet && (
        <Rect
          x={layout.left}
          y={layout.top}
          width={layout.width}
          height={layout.height}
          fill={colors.surface}
          stroke={colors.line}
          strokeWidth={2}
        />
      )}
      {!grid && drawn}
      {fog && (
        <G transform={toScreen(fog, layout)}>
          <Fogged fog={fog} />
        </G>
      )}
      {grid && (
        <G transform={toScreen(grid, layout)}>
          <Dots {...grid} />
        </G>
      )}
      {grid && drawn}
    </Svg>
  );
}
