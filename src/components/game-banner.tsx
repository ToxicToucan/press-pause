import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { Game } from '@/domain/game';
import type { Size } from '@/domain/picture';
import { usePhoto } from '@/state/photos';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';
import { minTop, useLayout, useScreenInsets } from '@/theme/layout';

import { InsideWindow } from './app-text';
import { BackLink } from './back-link';
import { bannerArt, bannerOverlay, type BannerOverlay } from './banner-art';
import { coverFor } from './cover-art';
import { CroppedPhoto } from './cropped-photo';
import { Timer } from './timer';

/** The height of the clock when the banner runs under it, or 0 when it is somewhere else. */
export function useBannerClock(): number {
  const { top } = useScreenInsets();
  return top > minTop ? top : 0;
}

/** The game's picture across the top, with the way back and the timer in front of it. */
export function GameBanner({ game, onBack }: { game: Game; onBack: () => void }) {
  const insets = useScreenInsets();
  const window = useWindowDimensions();
  const { twoPane } = useLayout();
  const clock = useBannerClock();
  const styles = useStyles(makeStyles);
  const minHeight = clock ? Math.max(212, clock + 140) : twoPane ? 168 : 190;
  // Large text can make it taller than planned, so it is measured too.
  const [measured, setMeasured] = useState<Size>();
  const size = measured ?? { width: window.width - insets.left - insets.right, height: minHeight };
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        const width = Math.round(layout.width);
        const height = Math.round(layout.height);
        if (width !== size.width || height !== size.height) setMeasured({ width, height });
      }}
      style={{ marginLeft: insets.left, marginRight: insets.right }}>
      <BannerPicture game={game} size={size} clock={clock} />
      <View style={[styles.front, { minHeight, paddingTop: insets.top + (clock ? space.xs : 0) }]}>
        <BackPlate onPress={onBack} />
        <TimerPlate gameId={game.id} />
      </View>
    </View>
  );
}

/** The way back, readable on any picture. */
export function BackPlate({ onPress }: { onPress: () => void }) {
  const { bevel } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.plate, styles.back]}>
      <BackLink onPress={onPress} tone={bevel ? 'onSurfaceRaised' : 'link'} />
    </View>
  );
}

export function TimerPlate({ gameId }: { gameId: string }) {
  const styles = useStyles(makeStyles);
  return (
    <InsideWindow value={true}>
      <View style={[styles.plate, styles.timer]}>
        <Timer gameId={gameId} />
      </View>
    </InsideWindow>
  );
}

type PictureProps = {
  game: Pick<Game, 'id' | 'genre' | 'cover' | 'banner'>;
  size: Size;
  clock: number;
};

/** Fills its parent. */
export function BannerPicture({ game, size: { width, height }, clock }: PictureProps) {
  const { covers, colors } = useTheme();
  const { id, genre } = game;
  const code = game.banner ?? game.cover;
  const photo = usePhoto(code);
  const { scene, palette: name, mirrored } = coverFor({ id, genre, cover: code });
  const palette = covers[name];
  const hasPhoto = photo !== null;
  const art = useMemo(
    () => (hasPhoto ? null : bannerArt(scene, width, height, { mirrored, clock })),
    [hasPhoto, scene, width, height, mirrored, clock],
  );
  const overlay = useMemo(() => art ?? bannerOverlay(width, height, clock), [art, width, height, clock]);
  return (
    <View accessible={false} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.art]}>
      {photo && <CroppedPhoto photo={photo} />}
      <Cells overlay={overlay}>
        {art && <Rect width={art.columns} height={art.rows} fill={palette[art.base]} />}
        {art?.layers.map(({ shade, path }) => (
          <Path key={shade} d={path} stroke={palette[shade]} strokeWidth={1.08} />
        ))}
        {overlay.shadeUnderClock !== '' && (
          <Path d={overlay.shadeUnderClock} stroke={palette[3]} strokeWidth={1.08} />
        )}
        <Path d={overlay.fade} stroke={colors.background} strokeWidth={1.08} />
      </Cells>
    </View>
  );
}

function Cells({ overlay, children }: { overlay: BannerOverlay; children: ReactNode }) {
  return (
    <Svg
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMax slice"
      viewBox={`0 0 ${overlay.columns} ${overlay.rows}`}
      style={StyleSheet.absoluteFill}>
      <G fill="none">{children}</G>
    </Svg>
  );
}

const styles = StyleSheet.create({ art: { overflow: 'hidden' } });

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    front: {
      justifyContent: 'space-between',
      gap: space.lg,
      paddingHorizontal: space.lg,
      paddingBottom: space.sm,
    },
    plate: {
      borderWidth,
      backgroundColor: theme.colors.surface,
      ...edges(theme, 'raised', theme.colors.line),
    },
    back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
    timer: {
      alignSelf: 'flex-end',
      maxWidth: '100%',
      padding: 6,
      paddingRight: space.md,
      ...edges(theme, 'raised', theme.colors.mainLine),
    },
  });
