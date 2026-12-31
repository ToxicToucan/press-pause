/** The front of a box in the style of its console, with the cover in it. */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { BoxSize } from '@/domain/shelves/bookcase';
import { boxKinds } from '@/domain/shelves/box-kinds';

import { AppText } from '@/components/ui/app-text';
import type { BoxLooks } from './box';
import { ConsoleLogo } from './console-logo';
import type { BoxFront, Pattern } from './front-layouts';
import { useBoxZoom, useLetters } from './zoom';

const still = { variant: 'small', maxFontSizeMultiplier: 1, accessible: false } as const;
const stripHeight = 18;
/** Covers are 56 by 75. */
const pictureShape = 56 / 75;

const ring = (x: number, y: number, wide: number, high = wide) =>
  `M${x - wide} ${y}a${wide} ${high} 0 1 0 ${wide * 2} 0a${wide} ${high} 0 1 0 ${-wide * 2} 0`;
const every = (step: number, until: number, draw: (at: number) => string) =>
  Array.from({ length: Math.floor(until / step) }, (_, at) => draw((at + 1) * step)).join('');

/** Lines behind what is printed, for a field of that size. */
const lines: Record<Pattern, (wide: number, high: number) => string> = {
  slant: (w, h) => every(7, h * 0.4, (at) => `M0 ${h * 0.62 + at}L${w} ${h * 0.62 + at - w * 0.8}`),
  lines: (w, h) => [4, 7, 10].map((at) => `M0 ${h - at}h${w}`).join(''),
  sweep: (w) => ring(w, 0, w * 0.96),
  ribs: (w, h) => every(w / 4, w * 0.9, (at) => `M${at} 0v${h}`),
  grooves: (w, h) => every(5, h * 0.7, (at) => ring(w / 2, h, at)),
  rings: (w, h) => ring(w / 2, h * 0.82, w * 0.62, h * 0.05),
  eye: (w, h) => ring(w / 2, h - w * 0.45, w * 0.22) + ring(w / 2, h - w * 0.45, w * 0.08),
  grid: (w, h) => every(5, w, (at) => `M${at} 0v${h}`) + every(5, h, (at) => `M0 ${at}h${w}`),
};
/** The pattern of lines behind a word on the front of a box. */
function Lines({
  pattern,
  wide,
  high,
  color,
}: {
  pattern: Pattern;
  wide: number;
  high: number;
  color: string;
}) {
  return (
    <Svg width={wide} height={high} style={StyleSheet.absoluteFill}>
      <Path
        d={lines[pattern](wide, high)}
        stroke={color}
        strokeWidth={(pattern === 'sweep' ? 3 : 1) * useBoxZoom()}
        fill="none"
      />
    </Svg>
  );
}

/** A cover is upright. Here it fills a field of any shape. */
export function Art({ wide, high, children }: { wide: number; high: number; children: ReactNode }) {
  const across = Math.max(wide, high * pictureShape);
  const over = across / pictureShape - high;
  return (
    <View style={{ width: wide, height: high, overflow: 'hidden' }}>
      {/* What matters on a cover is rarely at its very bottom. */}
      <View style={{ position: 'absolute', width: across, left: (wide - across) / 2, top: -over * 0.35 }}>
        {children}
      </View>
    </View>
  );
}

/** The front of a box in the way of its console. Nothing lies on the cover but the stars. */
export function DressedFront({ looks, size, front }: { looks: BoxLooks; size: BoxSize; front: BoxFront }) {
  const { joke, facts, picture, title, foot, tag } = looks;
  const zoom = useBoxZoom();
  const letters = useLetters();
  const strip = stripHeight * zoom;
  // What the player reads on it, and how large each part is. A box of this console is so many millimeters
  // wide, and `millimeter` is how large one is here, so every part keeps its real proportions.
  const words = [letters(stripHeight), { color: front.top[1] }];
  const { top, side, panel, edge, behind } = front;
  const millimeter = size.width / boxKinds[looks.kind].size[0];
  const around = edge ? Math.round(edge.wide * millimeter) : 0;
  // Inside the line around the box.
  const [wide, high] = [size.width - 4 * zoom, size.height - 4 * zoom];
  const [inWide, inHigh] = [wide - around * 2, high - around * 2];
  const sideWide = side ? Math.round(side.wide * millimeter) : 0;
  const column = inWide - sideWide;
  const artHigh = inHigh - strip;
  // Next to a panel the picture keeps its shape. Without one it fills the column.
  const artWide = panel ? Math.round(artHigh * pictureShape) : column;
  const [system, year] = facts;
  // Where its name isn't on the front already, it takes the place of the year.
  const isNamed = Boolean(side ?? panel);
  const hasYear = isNamed && year && ((system ?? '').length + year.length) * 8 * zoom + 14 * zoom <= column;
  // The strip along the side, with the name of the console written upward.
  const band = side && (
    <View style={{ width: sideWide, height: inHigh, backgroundColor: side.inks[0], overflow: 'hidden' }}>
      {side.pattern && <Lines pattern={side.pattern} wide={sideWide} high={inHigh} color={side.inks[2]} />}
      <Upward word={side.word} wide={sideWide} high={inHigh} color={side.inks[1]} />
    </View>
  );
  return (
    <View style={[styles.whole, { padding: around, backgroundColor: edge?.color ?? top[0] }]}>
      {edge?.pattern && <Lines pattern={edge.pattern} wide={wide} high={high} color={top[2]} />}
      {side?.at === 'left' && band}
      <View style={{ width: column }}>
        <View style={[styles.strip, { height: strip, backgroundColor: behind ?? top[0] }]}>
          <View style={[styles.system, { paddingHorizontal: 3 * zoom, backgroundColor: top[0] }]}>
            <AppText {...still} numberOfLines={1} style={words}>
              {system}
            </AppText>
          </View>
          {isNamed ? (
            <AppText {...still} numberOfLines={1} style={words}>
              {hasYear ? year : ''}
            </AppText>
          ) : (
            <View
              style={[styles.short, { paddingHorizontal: 2 * zoom, margin: zoom, backgroundColor: top[1] }]}>
              <AppText {...still} numberOfLines={1} style={[letters(14, 14), { color: top[0] }]}>
                {tag?.[1]}
              </AppText>
            </View>
          )}
        </View>
        <View style={styles.row}>
          <View>
            <Art wide={artWide} high={artHigh}>
              {picture}
            </Art>
            {foot}
          </View>
          {panel && joke && (
            <View
              style={{
                width: column - artWide,
                height: artHigh,
                backgroundColor: panel.inks[0],
                overflow: 'hidden',
              }}>
              <Lines pattern={panel.pattern} wide={column - artWide} high={artHigh} color={panel.inks[2]} />
              <ConsoleLogo
                joke={joke}
                colors={['', panel.inks[2], 'transparent', panel.inks[1]]}
                width={column - artWide}
              />
              <AppText
                {...still}
                numberOfLines={2}
                style={[
                  styles.title,
                  letters(14, 14),
                  { paddingHorizontal: 4 * zoom, color: panel.inks[1] },
                ]}>
                {title}
              </AppText>
            </View>
          )}
        </View>
      </View>
      {side?.at === 'right' && band}
    </View>
  );
}

/** A name from bottom to top, as large as the band allows. */
function Upward({ word, wide, high, color }: { word: string; wide: number; high: number; color: string }) {
  const zoom = useBoxZoom();
  // All its letters are 0.64 of their size wide.
  const tall = Math.floor(Math.min(wide * 1.05, (high - 6 * zoom) / (word.length * 0.64)));
  return (
    <View
      style={[
        styles.upward,
        {
          paddingRight: 3 * zoom,
          width: high,
          height: wide,
          left: (wide - high) / 2,
          top: (high - wide) / 2,
        },
      ]}>
      <AppText
        {...still}
        variant="label"
        numberOfLines={1}
        style={{ color, fontSize: tall, lineHeight: wide }}>
        {word}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  whole: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  row: { flexDirection: 'row' },
  strip: { flexDirection: 'row', justifyContent: 'space-between' },
  system: { flexShrink: 0 },
  short: { flexShrink: 0, justifyContent: 'center' },
  title: { paddingTop: 1 },
  upward: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'flex-end',
    transform: [{ rotate: '-90deg' }],
  },
});
