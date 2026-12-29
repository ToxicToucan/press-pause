/** A small picture of a game's page, in Options. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import type { Size } from '@/domain/pictures/picture';
import type { GamePicture } from '@/state/preferences';
import { borderWidth, useStyles, type Theme } from '@/theme';

import { BannerPicture } from './game-banner';
import { GameBackdrop } from './game-backdrop';

/** Drawn at full size and shrunk, or its squares would be huge. */
const scale = 0.3;

type Props = {
  game: Pick<Game, 'id' | 'genre' | 'cover' | 'banner'>;
  picture: GamePicture;
  selected: boolean;
};

/** A game page in miniature, with blank windows. */
export function PagePreview({ game, picture, selected }: Props) {
  const styles = useStyles(makeStyles);
  const [size, setSize] = useState<Size>();
  const page = size && { width: size.width / scale, height: size.height / scale };
  const banner = page && { width: page.width, height: Math.round(page.height * 0.28) };
  return (
    <View accessible={false} style={[styles.page, selected && styles.selected]}>
      <View style={styles.fill} onLayout={(event) => setSize(event.nativeEvent.layout)}>
        {page && banner && (
          <View style={[styles.pictures, page]}>
            {picture !== 'banner' && (
              <View style={[styles.behind, picture === 'both' && { top: banner.height }]}>
                <GameBackdrop game={game} size={page} />
              </View>
            )}
            {picture !== 'backdrop' && (
              <View style={banner}>
                <BannerPicture game={game} size={banner} clock={0} />
              </View>
            )}
          </View>
        )}
        <View style={[styles.windows, picture !== 'backdrop' && styles.underBanner]}>
          <View style={styles.title} />
          <View style={[styles.window, styles.main]} />
          <View style={styles.window} />
        </View>
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: {
      aspectRatio: 0.72,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.background,
    },
    selected: { borderColor: colors.accent },
    fill: { flex: 1, overflow: 'hidden' },
    behind: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
    pictures: { position: 'absolute', top: 0, left: 0, transform: [{ scale }], transformOrigin: 'top left' },
    windows: { flex: 1, gap: 6, padding: 8 },
    underBanner: { paddingTop: '46%' },
    title: { width: '70%', height: 6, backgroundColor: colors.onBackground },
    window: { height: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
    main: { height: 32, borderColor: colors.mainLine },
  });
