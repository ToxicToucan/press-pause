/** The cover of a game, drawn or a photo. */

import { View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { Game } from '@/domain/games/game';
import { usePhoto } from '@/state/pictures/photos';
import { borderWidth, edges, useTheme } from '@/theme';

import { CroppedPhoto } from './cropped-photo';
import { coverArt, coverFor } from './cover-art';
import { coverHeight, coverWidth } from './cover-scenes';

type CoverOwner = Pick<Game, 'id' | 'genre' | 'cover'>;

/** The pixel art of a game's cover, to go inside a drawing. It is `coverWidth` by `coverHeight`. */
export function CoverScene({ game }: { game: CoverOwner }) {
  const { covers } = useTheme();
  const { scene, palette: paletteName, mirrored } = coverFor(game);
  const palette = covers[paletteName];
  const { base, layers } = coverArt(scene);
  return (
    <>
      <Rect width={coverWidth} height={coverHeight} fill={palette[base]} />
      <G transform={mirrored ? `translate(${coverWidth} 0) scale(-1 1)` : undefined}>
        {layers.map(({ shade, path }) => (
          <Path key={shade} d={path} fill={palette[shade]} />
        ))}
      </G>
    </>
  );
}

/** The player's photo, or pixel art standing in for box art. Decorative, so always show the title next to it. */
export function Cover({
  game,
  outline,
  fills,
}: {
  game: CoverOwner;
  /** A border color in place of the usual one. */
  outline?: string;
  /** As high as its parent, for one that stands beside something that can grow. */
  fills?: boolean;
}) {
  const theme = useTheme();
  const photo = usePhoto(game.cover, 'small');
  const { colors } = theme;
  return (
    <View
      accessible={false}
      style={{
        width: '100%',
        ...(fills ? { flex: 1 } : { aspectRatio: coverWidth / coverHeight }),
        borderWidth,
        ...(outline ? { borderColor: outline } : edges(theme, 'sunken', colors.line)),
        overflow: 'hidden',
      }}>
      {photo ? (
        <CroppedPhoto photo={photo} canFit />
      ) : photo === undefined ? null : (
        <Svg
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid slice"
          viewBox={`0 0 ${coverWidth} ${coverHeight}`}>
          <CoverScene game={game} />
        </Svg>
      )}
    </View>
  );
}
