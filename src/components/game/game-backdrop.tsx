/** The picture behind a game's page. */

import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Game } from '@/domain/games/game';
import type { Size } from '@/domain/pictures/picture';
import { usePhoto } from '@/state/pictures/photos';
import { useTheme } from '@/theme';
import { usePageSize } from '@/theme/layout';

import {
  backdropArt,
  backdropFade,
  backdropShades,
  type BackdropArt,
} from '@/components/pictures/backdrop-art';
import { coverFor } from '@/components/pictures/cover-art';

/** How far it takes to appear when it starts partway down the page. */
const fade = 110;
/** A blur is pale at the edges, so it runs past them. */
const bleed = 20;

type Props = {
  game: Pick<Game, 'id' | 'genre' | 'cover' | 'banner'>;
  /** The whole page unless given. */
  size?: Size;
  /** Starts softly under the banner instead of filling the screen. */
  underBanner?: boolean;
};

/** The game's picture behind the page, in shades of one theme color. */
export function GameBackdrop({ game, size, underBanner = false }: Props) {
  const page = usePageSize();
  const { width, height } = size ?? page;
  const code = game.banner ?? game.cover;
  const photo = usePhoto(code);
  if (photo === undefined) return null;
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.backdrop, { width, height }]}>
      {photo ? (
        <PhotoBackdrop uri={photo.uri} width={width} fadeIn={underBanner} />
      ) : (
        <PixelBackdrop game={game} code={code} size={{ width, height }} fadeIn={underBanner ? fade : 0} />
      )}
    </View>
  );
}

type PixelProps = {
  game: Props['game'];
  code: string | null;
  size: Size;
  fadeIn: number;
};

/** The last few drawings, so going back to a game shows its backdrop at once. */
const drawn = new Map<string, BackdropArt>();

/** The drawing of the cover, large and faint. */
function PixelBackdrop({ game: { id, genre }, code, size: { width, height }, fadeIn }: PixelProps) {
  const { colors } = useTheme();
  const { scene, mirrored } = coverFor({ id, genre, cover: code });
  const key = [scene, mirrored, width, height, fadeIn].join();
  const [made, setMade] = useState<{ key: string; art: BackdropArt }>();
  const art = made?.key === key ? made.art : drawn.get(key);

  // Drawn after the page is up, so opening a game never waits for it.
  useEffect(() => {
    if (drawn.has(key)) return;
    const timer = setTimeout(() => {
      if (drawn.size > 5) drawn.clear();
      const next = backdropArt(scene, width, height, { mirrored, fadeIn });
      drawn.set(key, next);
      setMade({ key, art: next });
    });
    return () => clearTimeout(timer);
  }, [key, scene, mirrored, width, height, fadeIn]);

  if (!art) return null;
  const shades = backdropShades(colors.background, colors.accent);
  return (
    <Svg
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMin slice"
      viewBox={`0 0 ${art.columns} ${art.rows}`}>
      {art.layers.map(({ level, path }) => (
        <Path key={level} d={path} stroke={shades[level]} strokeWidth={1.08} fill="none" />
      ))}
    </Svg>
  );
}

/** A photo, blurred and in one color. */
function PhotoBackdrop({ uri, width, fadeIn }: { uri: string; width: number; fadeIn: boolean }) {
  const { colors } = useTheme();
  const shade = backdropShades(colors.background, colors.accent)[3];
  const darkens = lightness(shade) < lightness(colors.background);
  const cells = backdropFade(width, fade);
  return (
    <View style={[StyleSheet.absoluteFill, styles.blend, { backgroundColor: colors.background }]}>
      <Image source={{ uri }} resizeMode="cover" blurRadius={9} style={styles.photo} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#808080', mixBlendMode: 'color' }]} />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: shade, mixBlendMode: darkens ? 'screen' : 'multiply' },
        ]}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.background, mixBlendMode: darkens ? 'darken' : 'lighten' },
        ]}
      />
      {fadeIn && (
        <Svg
          width="100%"
          height={fade}
          preserveAspectRatio="xMidYMin slice"
          viewBox={`0 0 ${cells.columns} ${cells.rows}`}
          style={styles.fade}>
          <Path d={cells.path} stroke={colors.background} strokeWidth={1.08} fill="none" />
        </Svg>
      )}
    </View>
  );
}

const lightness = (hex: string) =>
  [0.3, 0.59, 0.11].reduce(
    (sum, weight, i) => sum + weight * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16),
    0,
  );

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
  // Keeps the blending to this picture, instead of everything under it.
  blend: { isolation: 'isolate', overflow: 'hidden' },
  photo: { position: 'absolute', top: -bleed, left: -bleed, right: -bleed, bottom: -bleed },
  fade: { position: 'absolute', top: 0, left: 0 },
});
