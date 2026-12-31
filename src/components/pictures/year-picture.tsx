/** Draws the picture of a year. */

import type { Ref } from 'react';
import Svg, { ClipPath, Defs, G, Image, Rect, Text } from 'react-native-svg';

import type { Game } from '@/domain/games/game';
import { placePhoto, showsWhole, type Size } from '@/domain/pictures/picture';
import { monthName } from '@/domain/games/year';
import { coverGrid, describeHours, type YearPicture } from '@/domain/pictures/year-picture';
import { usePhoto } from '@/state/pictures/photos';
import { useTheme } from '@/theme';

import { CoverScene } from './cover';
import { coverHeight, coverWidth } from './cover-scenes';
import { pictureEdges, PictureWindow, signatureUp } from './picture-window';

const { width, left, right } = pictureEdges;
const gap = 8;
const gridTop = 126;
const lineHeight = 24;

/** Where the covers go, and how high the picture is. The units are the ones it is drawn in. */
export function yearLayout(count: number) {
  const { across, shown } = coverGrid(count);
  const each = (right - left - gap * (across - 1)) / across;
  const cover = { width: each, height: (each * coverHeight) / coverWidth };
  const gridEnd = gridTop + Math.ceil(shown / across) * (cover.height + gap);
  const more = count - shown;
  return {
    cover,
    shown,
    more,
    moreY: gridEnd + 14,
    placeOf: (index: number) => ({
      x: left + (index % across) * (each + gap),
      y: gridTop + Math.floor(index / across) * (cover.height + gap),
    }),
    size: {
      width,
      height: Math.ceil(gridEnd + (more > 0 ? lineHeight : 0) + 24 + signatureUp),
    } satisfies Size,
  };
}

/** One cover inside the drawing: the picture the player picked, or the pixel art the app chose. */
function DrawnCover({ game, x, y, size }: { game: Game; x: number; y: number; size: Size }) {
  const { colors } = useTheme();
  const photo = usePhoto(game.cover, 'small');
  const id = `cover-${game.id}`;
  // A cover with another shape than its place is shown whole, over a faint larger copy that fills the
  // edges.
  const isWhole = photo && showsWhole(photo, size, photo.crop, photo.fitting);
  const fill = photo && placePhoto(photo, size, photo.crop);
  const scale = photo ? Math.min(size.width / photo.width, size.height / photo.height) : 1;
  const whole = photo && {
    width: photo.width * scale,
    height: photo.height * scale,
    left: (size.width - photo.width * scale) / 2,
    top: (size.height - photo.height * scale) / 2,
  };
  const drawn = (place: NonNullable<typeof fill>, opacity = 1) =>
    photo && (
      <Image
        href={{ uri: photo.uri }}
        x={place.left}
        y={place.top}
        width={place.width}
        height={place.height}
        preserveAspectRatio="none"
        opacity={opacity}
      />
    );
  return (
    <G transform={`translate(${x} ${y})`}>
      <Defs>
        <ClipPath id={id}>
          <Rect width={size.width} height={size.height} />
        </ClipPath>
      </Defs>
      <Rect width={size.width} height={size.height} fill={colors.shadow} />
      {fill && whole ? (
        <G clipPath={`url(#${id})`}>
          {isWhole && drawn(fill, 0.35)}
          {drawn(isWhole ? whole : fill)}
        </G>
      ) : (
        photo === null && (
          <G transform={`scale(${size.width / coverWidth})`}>
            <CoverScene game={game} />
          </G>
        )
      )}
      <Rect width={size.width} height={size.height} fill="none" stroke={colors.panelLine} strokeWidth={2} />
    </G>
  );
}

/** One year as a window from an old computer, drawn as a single picture so that it can be shared. */
export function YearCard({ picture, ref }: { picture: YearPicture; ref: Ref<Svg> }) {
  const { colors, type } = useTheme();
  const { year, minutes, beaten, busiest, games } = picture;
  const { cover, shown, more, moreY, placeOf, size } = yearLayout(games.length);
  // Only what there is something to say about.
  const facts = [
    [String(games.length), games.length === 1 ? 'game' : 'games'],
    beaten > 0 && [String(beaten), 'beaten'],
    busiest !== null && [monthName(busiest, 'short'), 'busiest'],
  ].filter((fact): fact is string[] => Boolean(fact));
  const body = { fontFamily: type.body.fontFamily, fontSize: type.body.fontSize };
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${size.width} ${size.height}`}>
      <PictureWindow heading={`${year} in games`} height={size.height} />
      {facts.map(([value, label], index) => (
        <G key={label}>
          <Text
            x={left + index * 98}
            y={90}
            fill={colors.text}
            fontFamily={type.label.fontFamily}
            fontSize={27.5}>
            {value}
          </Text>
          <Text x={left + index * 98} y={111} fill={colors.textMuted} {...body}>
            {label}
          </Text>
        </G>
      ))}
      {games.slice(0, shown).map((game, index) => (
        <DrawnCover key={game.id} game={game} size={cover} {...placeOf(index)} />
      ))}
      {more > 0 && (
        <Text x={left} y={moreY} fill={colors.textMuted} {...body}>
          {`and ${more} more`}
        </Text>
      )}
      {minutes !== null && (
        <Text x={left} y={size.height - signatureUp} fill={colors.textMuted} {...body}>
          {`${describeHours(minutes)} played`}
        </Text>
      )}
    </Svg>
  );
}
