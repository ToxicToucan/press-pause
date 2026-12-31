/** The picture along the top of a game's page. */

import { useMemo, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { Game } from '@/domain/games/game';
import {
  centered,
  isCentered,
  moveCrop,
  photoCode,
  photoIdOf,
  type Crop,
  type Size,
} from '@/domain/pictures/picture';
import { useJournal } from '@/state/journal-context';
import { usePhoto } from '@/state/pictures/photos';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';
import { minTop, useLayout, usePageSize, useScreenInsets } from '@/theme/layout';

import { AppText, InsideWindow } from '@/components/ui/app-text';
import { BannerMenu } from '@/components/pictures/banner-menu';
import { bannerArt, bannerOverlay, type BannerOverlay } from '@/components/pictures/banner-art';
import { Button } from '@/components/ui/button';
import { useCropMoves } from '@/components/pictures/crop-box';
import { coverFor } from '@/components/pictures/cover-art';
import { CroppedPhoto } from '@/components/pictures/cropped-photo';
import { useShakeThenHold } from '@/components/touch/motion';
import { StatusBadge } from '@/components/library/status-menu';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';

/** The height of the clock when the banner runs under it, or 0 when it is somewhere else. */
export function useBannerClock(): number {
  const { top } = useScreenInsets();
  return top > minTop ? top : 0;
}

type BannerProps = {
  game: Game;
  onBack: () => void;
  onMore: () => void;
  onPad: () => void;
  /** The picture is being moved, so nothing else on the page should. */
  isMoving: boolean;
  onMoving: (isMoving: boolean) => void;
};

/** The game's picture across the top, with the way back and the status in front. Hold it to change it. */
export function GameBanner({ game, onBack, onMore, onPad, isMoving, onMoving }: BannerProps) {
  const { games } = useJournal();
  const offerUndo = useUndo();
  const [menuIsOpen, setMenuIsOpen] = useState(false);
  const [moved, setMoved] = useState<Crop | null>(null);
  const insets = useScreenInsets();
  const page = usePageSize();
  const { twoPane } = useLayout();
  const clock = useBannerClock();
  const styles = useStyles(makeStyles);
  const minHeight = clock ? Math.max(212, clock + 140) : twoPane ? 168 : 190;
  // Large text can make it taller than planned, so it is measured too.
  const [measured, setMeasured] = useState<Size>();
  const size = measured ?? { width: page.width - insets.left - insets.right, height: minHeight };
  // The player's own banner, or else the cover, or else a drawn one.
  const { id, cover, banner } = game;
  const code = banner ?? cover;
  const photo = usePhoto(code);
  const photoId = photo ? photoIdOf(code) : null;
  // While the picture is moved, what the finger does wins over what is saved.
  const crop = moved ?? photo?.crop ?? centered;
  const moves = useCropMoves({ ...(photo ?? size), crop }, size, setMoved, (by) =>
    setMoved(moveCrop(photo ?? size, size, crop, { x: 0, y: 0, scale: 1, ...by })),
  );
  // Saved in the background, with undo when it worked and another try when it didn't.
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
  const held = useShakeThenHold(() => setMenuIsOpen(true));
  return (
    <Animated.View
      onLayout={({ nativeEvent: { layout } }) => {
        const width = Math.round(layout.width);
        const height = Math.round(layout.height);
        if (width !== size.width || height !== size.height) setMeasured({ width, height });
      }}
      style={[{ marginLeft: insets.left, marginRight: insets.right }, held.style]}>
      <BannerPicture game={game} size={size} clock={clock} crop={isMoving ? crop : undefined} />
      {/* One layer over the picture: it either takes the fingers that move it, or a hold that opens
          the menu. */}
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
          onLongPress={held.hold}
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
          <View pointerEvents="box-none" style={styles.top}>
            <BackPlate onPress={onBack} />
            <View style={styles.right}>
              <MorePlate title={game.title} onPress={onMore} />
              <StatusBadge game={game} />
              <NotepadPlate title={game.title} onPress={onPad} />
            </View>
          </View>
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
    </Animated.View>
  );
}

/** Small to look at, full size to tap, like the status on the other side. The strip on iPhone Duo has its own. */
export function BackPlate({ onPress }: { onPress: () => void }) {
  const { colors, bevel } = useTheme();
  const styles = useStyles(makeStyles);
  const { inClockStrip } = useLayout();
  // Keeps the status on its side.
  if (inClockStrip) return <View />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <View style={[styles.plate, styles.arrow]}>
        <TabGlyph name="back" color={bevel ? colors.onSurfaceRaised : colors.link} />
      </View>
    </Pressable>
  );
}

/** Everything about the game that isn't on its page, beside the status. */
export function MorePlate({ title, onPress }: { title: string; onPress: () => void }) {
  const { colors, bevel } = useTheme();
  const styles = useStyles(makeStyles);
  const dot = [styles.dot, { backgroundColor: bevel ? colors.onSurfaceRaised : colors.link }];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`More for ${title}`}
      accessibilityHint="Edit, picture, sharing, copies, playthroughs, archive and delete"
      onPress={onPress}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <View style={[styles.plate, styles.arrow, styles.dots]}>
        <View style={dot} />
        <View style={dot} />
        <View style={dot} />
      </View>
    </Pressable>
  );
}

/** Flips to Notepad mode, in the folder of this game. As big as what is beside it. */
export function NotepadPlate({ title, onPress }: { title: string; onPress: () => void }) {
  const { colors, bevel } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Notepad mode"
      accessibilityHint={`Shows ${title} as folders and pages`}
      onPress={onPress}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
      <View style={[styles.plate, styles.arrow]}>
        <TabGlyph name="pad" color={bevel ? colors.onSurfaceRaised : colors.link} />
      </View>
    </Pressable>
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

/** The pattern drawn over a banner. It is stretched to cover the whole of it, however wide the screen is. */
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
    back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    arrow: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.8, transform: [{ translateX: 2 }, { translateY: 2 }] },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    right: { flexDirection: 'row' },
    dots: { flexDirection: 'row', gap: 3 },
    dot: { width: 4, height: 4 },
    hint: { alignSelf: 'center', paddingHorizontal: space.md, paddingVertical: space.xs },
    choices: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
  });
