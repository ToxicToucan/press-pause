/** Draws the picture for Send to a friend. */

import type { Ref } from 'react';
import Svg, { ClipPath, Defs, G, Image, Rect, Text } from 'react-native-svg';

import { describeEarned, shortDay, wrapText, type FriendPicture } from '@/domain/pictures/friend-picture';
import type { Game } from '@/domain/games/game';
import { placePhoto, showsWhole, type Size } from '@/domain/pictures/picture';
import { starsOf } from '@/domain/games/score';
import { describeHours, fitTitle } from '@/domain/pictures/year-picture';
import type { ShownPhoto } from '@/state/pictures/photos';
import { useTheme, type Theme } from '@/theme';
import { filledOf, starSize, StarSquares } from '@/components/library/stars';

import { CoverScene } from './cover';
import { coverHeight, coverWidth } from './cover-scenes';
import { pictureEdges, PictureWindow, signatureUp } from './picture-window';

const { left, right } = pictureEdges;
const across = right - left;
const top = 70;
/** A cover next to the title, in the shape of a game's box. */
const boxed: Size = {
  width: 126,
  height: Math.round((126 * coverHeight) / coverWidth),
};
const beside = 16;
const starScale = 1.9;
const starStep = starSize.width * starScale + 4;
const barStep = 42;

/** An average letter of the title font, for each point of its size. */
const titleLetter = 10.5 / 16.5;

/** Where the cover goes. A photo that shows whole keeps its shape, and a wide one goes above the title. */
function frameFor(photo: ShownPhoto | null): Size & { isWide: boolean } {
  if (!photo || !showsWhole(photo, boxed, photo.crop, photo.fitting)) return { ...boxed, isWide: false };
  const shape = photo.width / photo.height;
  if (shape > 1.2) return { width: across, height: Math.round(across / shape), isWide: true };
  const width = Math.min(boxed.width, boxed.height * shape);
  return { width, height: width / shape, isWide: false };
}

/** The larger letters when the title fits in them without cutting a word. */
function titleLines(title: string, room: number) {
  const inLarge = Math.floor(room / (22 * titleLetter));
  const large = wrapText(title, inLarge);
  if (large.length <= 3 && large.join(' ') === title.trim().replace(/\s+/g, ' ')) {
    return { lines: large, fontSize: 22, lineHeight: 27 };
  }
  const inSmall = Math.floor(room / (16.5 * titleLetter));
  const small = wrapText(title, inSmall);
  const lines =
    small.length > 4 ? [...small.slice(0, 3), fitTitle(small.slice(3).join(' '), inSmall)] : small;
  return { lines, fontSize: 16.5, lineHeight: 21 };
}

/** Where everything goes. The picture is as high as what is on it, so nothing leaves a hole. */
export function layOut(
  { title, about, hasCover, rating, minutes, finishedOn, achievements, bars, words }: FriendPicture,
  photo: ShownPhoto | null,
  { type, letterWidth }: Pick<Theme, 'type' | 'letterWidth'>,
) {
  // An SVG has no layout of its own like a page does. So this works out where each line goes, from the top
  // down, and `y` is how far it got.
  const frame = hasCover ? frameFor(photo) : null;
  const isBeside = frame !== null && !frame.isWide;
  const textX = isBeside ? left + frame.width + beside : left;
  const room = right - textX;
  const lineHeight = type.body.lineHeight;

  const titled = titleLines(title, room);
  let y = frame?.isWide ? top + frame.height + 14 : top;
  const titleY = titled.lines.map((_, index) => y + titled.fontSize * 0.85 + index * titled.lineHeight);
  y += titled.lines.length * titled.lineHeight;
  const aboutLines = about.map((line) => fitTitle(line, Math.floor(room / letterWidth)));
  const aboutY = aboutLines.map((_, index) => y + 16 + index * lineHeight);
  y += aboutLines.length * lineHeight;
  const starsY = y + 6;
  if (rating) y = starsY + starSize.height * starScale;
  y = Math.max(y, isBeside ? top + frame.height : 0) + 20;

  // Three numbers beside each other. They get smaller when they wouldn't fit.
  const day = finishedOn && shortDay(finishedOn);
  const facts = [
    minutes !== null && [describeHours(minutes), 'played'],
    achievements !== null && [String(achievements), describeEarned(achievements)],
    day && [day.day, ['finished', day.year].filter(Boolean).join(' ')],
  ].filter((fact): fact is string[] => Boolean(fact));
  const widthsAt = (size: number) =>
    facts.map(([value, label]) => Math.max(value.length * size * titleLetter, label.length * letterWidth));
  const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);
  const factSize = sum(widthsAt(22)) + 8 * (facts.length - 1) <= across ? 22 : 16.5;
  const widths = widthsAt(factSize);
  const gap = Math.min(24, (across - sum(widths)) / Math.max(1, facts.length - 1));
  const factX = widths.map((_, index) => left + sum(widths.slice(0, index)) + index * gap);
  const factY = y + 17;
  if (facts.length > 0) y += 60;

  const barY = bars.map((_, index) => y + 13 + index * barStep);
  if (bars.length > 0) y += bars.length * barStep + 8;

  const wordLines = words ? wrapText(words, Math.floor(across / letterWidth)) : [];
  const wordY = wordLines.map((_, index) => y + 13 + index * lineHeight);
  if (wordLines.length > 0) y += wordLines.length * lineHeight + 10;

  return {
    frame,
    textX,
    titled: { ...titled, y: titleY },
    about: { lines: aboutLines, y: aboutY },
    starsY,
    facts: { items: facts, x: factX, y: factY, size: factSize },
    barY,
    words: { lines: wordLines, y: wordY },
    // Room for the app's name, and for the window's edge under it.
    height: Math.ceil(y + 14 + signatureUp),
  };
}

type Props = {
  picture: FriendPicture;
  game: Pick<Game, 'id' | 'genre' | 'cover'>;
  /** Null shows the pixel art the game has. */
  photo: ShownPhoto | null;
  layout: ReturnType<typeof layOut>;
  ref: Ref<Svg>;
};

/** How far a game is, as a single drawing so that it can be sent to a friend. */
export function FriendCard({ picture, game, photo, layout, ref }: Props) {
  const { colors, type } = useTheme();
  // Only drawing. All places come from `layOut`.
  const { frame, textX, titled, about, starsY, facts, barY, words, height } = layout;
  const titleFont = type.label.fontFamily;
  const body = {
    fontFamily: type.body.fontFamily,
    fontSize: type.body.fontSize,
  };
  const placed = frame && photo && placePhoto(photo, frame, photo.crop);
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${pictureEdges.width} ${height}`}>
      <PictureWindow heading={picture.heading} height={height} />

      {frame && (
        <>
          <Defs>
            <ClipPath id="cover">
              <Rect x={left} y={top} width={frame.width} height={frame.height} />
            </ClipPath>
          </Defs>
          {photo && placed ? (
            <G clipPath="url(#cover)">
              <Image
                href={{ uri: photo.uri }}
                x={left + placed.left}
                y={top + placed.top}
                width={placed.width}
                height={placed.height}
                preserveAspectRatio="none"
              />
            </G>
          ) : (
            <G transform={`translate(${left} ${top}) scale(${frame.width / coverWidth})`}>
              <CoverScene game={game} />
            </G>
          )}
          <Rect
            x={left}
            y={top}
            width={frame.width}
            height={frame.height}
            fill="none"
            stroke={colors.mainLine}
            strokeWidth={2}
          />
        </>
      )}

      {titled.lines.map((line, index) => (
        <Text
          key={index}
          x={textX}
          y={titled.y[index]}
          fill={colors.text}
          fontFamily={titleFont}
          fontSize={titled.fontSize}>
          {line}
        </Text>
      ))}
      {about.lines.map((line, index) => (
        <Text key={index} x={textX} y={about.y[index]} fill={colors.textMuted} {...body}>
          {line}
        </Text>
      ))}
      {picture.rating &&
        [1, 2, 3, 4, 5].map((star) => (
          <G
            key={star}
            transform={`translate(${textX + (star - 1) * starStep} ${starsY}) scale(${starScale})`}>
            <StarSquares filled={filledOf(starsOf(picture.rating!), star)} />
          </G>
        ))}

      {facts.items.map(([value, label], index) => (
        <G key={label}>
          <Text
            x={facts.x[index]}
            y={facts.y}
            fill={colors.text}
            fontFamily={titleFont}
            fontSize={facts.size}>
            {value}
          </Text>
          <Text x={facts.x[index]} y={facts.y + 21} fill={colors.textMuted} {...body}>
            {label}
          </Text>
        </G>
      ))}

      {picture.bars.map(({ label, percent }, index) => (
        <G key={label}>
          <Text x={left} y={barY[index]} fill={colors.text} {...body}>
            {label}
          </Text>
          <Text x={right} y={barY[index]} textAnchor="end" fill={colors.textMuted} {...body}>
            {`${percent}%`}
          </Text>
          <Rect
            x={left}
            y={barY[index] + 8}
            width={across}
            height={10}
            fill="none"
            stroke={colors.mainLine}
            strokeWidth={1}
          />
          <Rect
            x={left}
            y={barY[index] + 8}
            width={(across * percent) / 100}
            height={10}
            fill={colors.accent}
          />
        </G>
      ))}

      {words.lines.map((line, index) => (
        <Text key={index} x={left} y={words.y[index]} fill={colors.text} {...body}>
          {line}
        </Text>
      ))}
    </Svg>
  );
}
