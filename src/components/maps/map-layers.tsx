/** Draws what is on a map: rooms, hallways, stamps, fog and the marker. */

import { memo, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { floorPlan, layerOf, penLine, type Drawing, type Grid, type Shape } from '@/domain/maps/drawing';
import { floorOf, floorsOf } from '@/domain/maps/floors';
import { fogShape, type Fog } from '@/domain/maps/fog';
import { spotUnder, type MapLayout, type OffLayer } from '@/domain/maps/map';
import { arrowTurn, stateOf, type Stamp } from '@/domain/maps/stamps';
import type { Size } from '@/domain/pictures/picture';
import { useTheme } from '@/theme';

import { floorInk } from './floor-ink';
import { doorInk, doorLooks, stampPaths } from './stamp-icons';

/** Red like a marker, which shows on nearly every picture. The dark line under it helps on red ones. */
const ink = { line: '#ff4d4d', under: '#2a0d0d' };

/** Squares of the grid to points of the screen. */
const toScreen = ({ across, down }: Grid, { left, top, width, height }: MapLayout) =>
  `translate(${left} ${top}) scale(${width / across} ${height / down})`;

/** Its side and the line around it, in squares. */
const box = { side: 1.8, line: 0.14 };
/** From the 11 by 10 grid of the icons. */
const iconScale = 1.25 / 11;

/** A small plate, so it reads on a picture too. Stairs that lead somewhere are filled in. */
function StampMark({ stamp, scale, turn }: { stamp: Stamp; scale: number; turn: number }) {
  const { colors } = useTheme();
  const { icon, x, y, to } = stamp;
  const door = icon === 'door' ? doorLooks[stateOf(stamp)] : null;
  const ink = door?.fill ? doorInk : to ? colors.onAccent : colors.text;
  return (
    <G transform={`translate(${x} ${y}) rotate(${-turn}) scale(${scale})`}>
      <Rect
        x={-box.side / 2}
        y={-box.side / 2}
        width={box.side}
        height={box.side}
        fill={door?.fill ?? (to ? colors.accent : colors.surface)}
        stroke={colors.text}
        strokeWidth={box.line}
      />
      {/* The plate stays upright on a turned map, but an arrow has to point the same way on it. */}
      <G
        transform={`rotate(${icon === 'arrow' ? arrowTurn(stamp) * 90 + turn : 0}) scale(${iconScale}) translate(-5.5 -5)`}>
        <Path d={door?.path ?? stampPaths[icon] ?? ''} fillRule="evenodd" fill={ink} />
      </G>
    </G>
  );
}

type RoomsProps = { shapes: Shape[]; ink: string; opacity: number };

/** The rooms of one floor. A line that is being drawn beside them doesn't work them out again. */
const Rooms = memo(
  function Rooms({ shapes, ink, opacity }: RoomsProps) {
    const { floor, walls } = floorPlan(shapes);
    return (
      <>
        <Path d={floor} fill={ink} fillOpacity={opacity} />
        <Path d={walls} stroke={ink} strokeWidth={0.25} strokeLinecap="square" fill="none" />
      </>
    );
  },
  (a, b) =>
    a.ink === b.ink &&
    a.opacity === b.opacity &&
    a.shapes.length === b.shapes.length &&
    a.shapes.every((shape, i) => shape === b.shapes[i]),
);

type DrawnProps = {
  drawing: Drawing;
  isSheet: boolean;
  off: readonly OffLayer[];
};

const Drawn = memo(function Drawn({ drawing, isSheet, off }: DrawnProps) {
  const { colors } = useTheme();
  const shapes = useMemo(
    () => drawing.shapes.filter((shape) => !off.includes(layerOf(shape))),
    [drawing, off],
  );
  const pens = shapes.filter((shape) => shape.kind === 'pen');
  return (
    <>
      {floorsOf({ ...drawing, shapes }).map((floor) => (
        <Rooms
          key={floor}
          shapes={shapes.filter((shape) => layerOf(shape) === 'floors' && floorOf(shape) === floor)}
          ink={floorInk(floor, colors.accent)}
          opacity={isSheet ? 0.25 : 0.45}
        />
      ))}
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

type StampsProps = Pick<DrawnProps, 'drawing' | 'off'> & { scale: number; turn: number };

/** On their own, because only they change size while a large map is zoomed, and stay upright on a turned one. */
const Stamps = memo(function Stamps({ drawing, off, scale, turn }: StampsProps) {
  if (off.includes('stamps')) return null;
  return drawing.shapes.map(
    (shape, i) => shape.kind === 'stamp' && <StampMark key={i} stamp={shape} scale={scale} turn={turn} />,
  );
});

/** Stamps never get smaller than this on the screen, whatever the size of the squares. */
const leastStamp = 14;
/** In steps, so they aren't drawn again at each move of a pinch. */
const stampScale = (side: number) => Math.max(1, Math.ceil((leastStamp / (box.side * side)) * 4) / 4);

type Range = { left: number; top: number; right: number; bottom: number; step: number };

/** Dots are drawn in blocks this large, so moving the map doesn't draw them again each time. */
const block = 16;
/** Closer together on the screen than this, only some of them show. */
const leastApart = 7;

/** The part of a large map that is on the screen. */
function inSight({ across, down }: Grid, layout: MapLayout, box: Size): Range {
  const side = layout.width / across;
  const corners = [0, box.width].flatMap((x) => [0, box.height].map((y) => spotUnder(layout, { x, y })));
  const [xs, ys] = [corners.map(({ x }) => x * across), corners.map(({ y }) => y * down)];
  const low = (at: number[]) => Math.max(0, Math.floor(Math.min(...at) / block) * block);
  const high = (at: number[], most: number) => Math.min(most, Math.ceil(Math.max(...at) / block) * block);
  return {
    left: low(xs),
    top: low(ys),
    right: high(xs, across),
    bottom: high(ys, down),
    step: side < leastApart ? 4 : 1,
  };
}

/** The dots that rooms and paths snap to. */
const Dots = memo(function Dots({ left, top, right, bottom, step }: Range) {
  const { colors } = useTheme();
  const path = useMemo(() => {
    let dots = '';
    for (let y = top; y <= bottom; y += step)
      for (let x = left; x <= right; x += step) dots += `M${x - 0.06} ${y - 0.06}h.12v.12h-.12z`;
    return dots;
  }, [left, top, right, bottom, step]);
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

/** One list, so a map that shows everything isn't drawn again for nothing. */
const noLayers: readonly OffLayer[] = [];
/** Of another floor only the rooms show through. */
const ghostOff: readonly OffLayer[] = ['lines'];

type Props = {
  /** The part of the screen the map is in. */
  box: Size;
  layout: MapLayout;
  /** There is no picture under it. */
  isSheet: boolean;
  drawing: Drawing | null;
  /** Another floor to draw after, which shows through. */
  ghost?: Drawing | null;
  /** The layers that don't show. */
  off?: readonly OffLayer[];
  fog: Fog | null;
  /** Shows the squares while something is drawn. What is drawn then lies over the fog, to see it. */
  grid?: Grid;
};

/**
 * What lies on a map: rooms, lines and fog. It is as large as the screen, never as the map, and
 * drawn again as the map moves. That keeps it sharp close up without a huge picture in memory.
 */
export function MapLayers({ box, layout, isSheet, drawing, ghost, off = noLayers, fog, grid }: Props) {
  const { colors } = useTheme();
  // The order is what matters here. What comes later lies on top: the paper, the drawing, the fog, and the
  // grid last.
  const { turn = 0 } = layout;
  const drawn = drawing && (
    <G transform={toScreen(drawing, layout)}>
      <Drawn drawing={drawing} isSheet={isSheet} off={off} />
      <Stamps drawing={drawing} off={off} scale={stampScale(layout.width / drawing.across)} turn={turn} />
    </G>
  );
  if (!isSheet && !drawing && !fog && !grid) return null;
  return (
    <Svg width={box.width} height={box.height} style={StyleSheet.absoluteFill}>
      <G
        transform={
          turn
            ? `rotate(${turn} ${layout.left + layout.width / 2} ${layout.top + layout.height / 2})`
            : undefined
        }>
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
            <Dots {...inSight(grid, layout, box)} />
          </G>
        )}
        {grid && ghost && (
          <G transform={toScreen(ghost, layout)} opacity={0.3}>
            <Drawn drawing={ghost} isSheet={isSheet} off={ghostOff} />
          </G>
        )}
        {grid && drawn}
      </G>
    </Svg>
  );
}
