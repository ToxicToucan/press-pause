import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { Game } from '@/domain/game';
import { centered, isCentered, moveCrop, photoCode, photoIdOf, type Crop, type Size } from '@/domain/picture';
import { useJournal } from '@/state/journal-provider';
import { usePhoto } from '@/state/photos';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';
import { minTop, useLayout, useScreenInsets } from '@/theme/layout';

import { AppText, InsideWindow } from './app-text';
import { BackLink } from './back-link';
import { BannerMenu } from './banner-menu';
import { bannerArt, bannerOverlay, type BannerOverlay } from './banner-art';
import { Button } from './button';
import { useCropMoves } from './crop-box';
import { coverFor } from './cover-art';
import { CroppedPhoto } from './cropped-photo';
import { StatusBadge } from './status-menu';
import { Timer } from './timer';
import { useUndo } from './undo';

/** The height of the clock when the banner runs under it, or 0 when it is somewhere else. */
export function useBannerClock(): number {
  const { top } = useScreenInsets();
  return top > minTop ? top : 0;
}

type BannerProps = {
  game: Game;
  onBack: () => void;
  /** The picture is being moved, so nothing else on the page should. */
  isMoving: boolean;
  onMoving: (isMoving: boolean) => void;
};

/** The game's picture across the top, with the way back, the status and the timer in front. Hold it to change it. */
export function GameBanner({ game, onBack, isMoving, onMoving }: BannerProps) {
  const { games } = useJournal();
  const offerUndo = useUndo();
  const [menuIsOpen, setMenuIsOpen] = useState(false);
  const [moved, setMoved] = useState<Crop | null>(null);
  const insets = useScreenInsets();
  const window = useWindowDimensions();
  const { twoPane } = useLayout();
  const clock = useBannerClock();
  const styles = useStyles(makeStyles);
  const minHeight = clock ? Math.max(212, clock + 140) : twoPane ? 168 : 190;
  // Large text can make it taller than planned, so it is measured too.
  const [measured, setMeasured] = useState<Size>();
  const size = measured ?? { width: window.width - insets.left - insets.right, height: minHeight };
  const { id, cover, banner } = game;
  const code = banner ?? cover;
  const photo = usePhoto(code);
  const photoId = photo ? photoIdOf(code) : null;
  const crop = moved ?? photo?.crop ?? centered;
  const moves = useCropMoves({ ...(photo ?? size), crop }, size, setMoved, (by) =>
    setMoved(moveCrop(photo ?? size, size, crop, { x: 0, y: 0, scale: 1, ...by })),
  );
  const save = (next: Crop) => {
    if (!photoId) return;
    games.setPictures(id, { banner: photoCode(photoId, next) }).then(
      () => offerUndo('Moved the picture', () => games.setPictures(id, { banner })),
      () => offerUndo("That didn't save", async () => save(next), 'Try again'),
    );
  };
  const finish = (next: Crop | null) => {
    if (next) save(next);
    onMoving(false);
  };
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => {
        const width = Math.round(layout.width);
        const height = Math.round(layout.height);
        if (width !== size.width || height !== size.height) setMeasured({ width, height });
      }}
      style={{ marginLeft: insets.left, marginRight: insets.right }}>
      <BannerPicture game={game} size={size} clock={clock} crop={isMoving ? crop : undefined} />
      {isMoving ? (
        <View {...moves} style={StyleSheet.absoluteFill} />
      ) : (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel="Banner picture"
          accessibilityHint="Hold it to move or change it"
          // VoiceOver's double tap opens the same choices.
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={() => setMenuIsOpen(true)}
          onLongPress={() => setMenuIsOpen(true)}
          delayLongPress={350}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        pointerEvents="box-none"
        style={[styles.front, { minHeight, paddingTop: insets.top + (clock ? space.xs : 0) }]}>
        {isMoving ? (
          <>
            <View pointerEvents="none" style={[styles.plate, styles.hint]}>
              <InsideWindow value={true}>
                <AppText variant="small">Drag to move, pinch to zoom</AppText>
              </InsideWindow>
            </View>
            <View style={styles.choices}>
              <Button label="Cancel" kind="quiet" small onPress={() => finish(null)} />
              <Button label="Done" small onPress={() => finish(moved)} />
            </View>
          </>
        ) : (
          <>
            <View pointerEvents="box-none" style={styles.top}>
              <BackPlate onPress={onBack} />
              <StatusBadge game={game} />
            </View>
            <TimerPlate gameId={id} />
          </>
        )}
      </View>
      {menuIsOpen && (
        <BannerMenu
          game={game}
          onClose={() => setMenuIsOpen(false)}
          onMove={
            photoId
              ? () => {
                  setMoved(null);
                  onMoving(true);
                }
              : undefined
          }
          onReset={photo && !isCentered(photo.crop) ? () => save(centered) : undefined}
        />
      )}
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
      <View style={styles.timer}>
        <Timer gameId={gameId} />
      </View>
    </InsideWindow>
  );
}

type PictureProps = {
  game: Pick<Game, 'id' | 'genre' | 'cover' | 'banner'>;
  size: Size;
  clock: number;
  /** Shows this part of the photo instead of the saved one. */
  crop?: Crop;
};

/** Fills its parent. */
export function BannerPicture({ game, size: { width, height }, clock, crop }: PictureProps) {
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
      {photo && <CroppedPhoto photo={crop ? { ...photo, crop } : photo} />}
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
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    hint: { alignSelf: 'center', paddingHorizontal: space.md, paddingVertical: space.xs },
    choices: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
    timer: { alignSelf: 'flex-end', maxWidth: '100%' },
  });
