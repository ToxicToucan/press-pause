import { memo } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';
import Svg from 'react-native-svg';

import { boxPoses, sidesOf, turns, type BoxPose, type BoxSize, type Matrix, type Side } from '@/domain/bookcase';
import type { Game } from '@/domain/game';
import { shortPlatform } from '@/domain/platform';
import { useTheme } from '@/theme';

import { AppText } from '../app-text';
import { CoverScene } from '../cover';
import { coverFor } from '../cover-art';
import { coverHeight, coverWidth } from '../cover-scenes';
import { CoverRating } from '../stars';

const toStyle = (matrix: Matrix) =>
  (Platform.OS === 'web'
    ? { transform: [{ matrix3d: matrix }] }
    : { transform: [{ matrix }] }) as unknown as ViewStyle;

const known = new Map<string, { side: Side; style: ViewStyle }[]>();
/** The sides of a box that stands still, worked out once for each size and pose. */
function sidesFor(size: BoxSize, pose: BoxPose) {
  const key = `${size.width} ${pose}`;
  let sides = known.get(key);
  if (!sides) {
    sides = sidesOf(size, turns[pose]).map(({ side, width, height, matrix }) => ({
      side,
      style: {
        position: 'absolute',
        width,
        height,
        left: -width / 2,
        top: -height / 2,
        ...toStyle(matrix),
      },
    }));
    known.set(key, sides);
  }
  return sides;
}

/** Drawn around a point: the middle of the box. */
export const Box = memo(function Box({ game, size, pose }: { game: Game; size: BoxSize; pose: BoxPose }) {
  const { covers, status, colors, type } = useTheme();
  const palette = covers[coverFor(game).palette];
  const rim = game.playState === 'notStarted' ? colors.line : status[game.playState].fill;
  const system = game.platform && shortPlatform(game.platform);
  return (
    <>
      {sidesFor(size, pose).map(({ side, style }) => (
        <View
          key={side}
          style={[
            style,
            { borderWidth: 2, borderColor: rim, overflow: 'hidden', backgroundColor: side === 'top' ? palette[1] : palette[0] },
          ]}>
          {side === 'front' && pose === 'cover' && (
            <>
              <Svg width="100%" height="100%" preserveAspectRatio="xMidYMid slice" viewBox={`0 0 ${coverWidth} ${coverHeight}`}>
                <CoverScene game={game} />
              </Svg>
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, backgroundColor: palette[3] }}>
                <AppText variant="small" style={{ color: palette[2] }}>{system}</AppText>
                <AppText variant="small" style={{ color: palette[2] }}>{game.releaseYear}</AppText>
              </View>
              {game.rating && <CoverRating rating={game.rating} />}
            </>
          )}
          {side === 'spine' && (
            <>
              <View style={{ height: 5, backgroundColor: palette[1] }} />
              <View style={{ position: 'absolute', left: (size.depth - 4 - size.height + 12) / 2, top: (size.height - size.depth) / 2, width: size.height - 12, height: size.depth - 4, justifyContent: 'center', transform: [{ rotate: '90deg' }] }}>
                <AppText numberOfLines={2} style={[type.small, { color: palette[2], lineHeight: 15 }]}>{game.title}</AppText>
              </View>
            </>
          )}
        </View>
      ))}
    </>
  );
});

export { boxPoses };
