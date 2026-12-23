import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { formatDate } from '@/domain/dates';
import { knownProgress } from '@/domain/known-progress';
import { describeStars, type Game, type GameStatus } from '@/domain/game';
import { useEntries } from '@/state/journal-provider';
import { space, useTheme } from '@/theme';

import { AchievementsLine } from './achievements';
import { AppText } from './app-text';
import { Button } from './button';
import { Panel } from './panel';
import { ProgressBar } from './progress-bar';

type Props = { game: Game; onChange: (change: Partial<GameStatus>) => void; onAchievements: () => void };

/** How far along the game is and what the player thinks of it. All of it is optional. */
export function Rating({ game, onChange, onAchievements }: Props) {
  const { stars, story, overall, review, hidesProgress, finishedOn } = game;
  const known = knownProgress(useEntries(game.id) ?? []);
  const bars = [
    ['Story', story],
    ['Overall', overall],
  ] as const;
  return (
    <Panel label="Progress and rating">
      {hidesProgress && <AppText variant="small">Progress is hidden. Change shows it.</AppText>}
      {bars.map(
        ([label, value]) =>
          value !== null &&
          !hidesProgress && (
            <View key={label} style={styles.bar}>
              <View style={styles.line}>
                <AppText>{label}</AppText>
                <AppText variant="small">{`${value}%`}</AppText>
              </View>
              <ProgressBar fraction={value / 100} />
            </View>
          ),
      )}
      <View style={styles.line}>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Pressable
              key={star}
              accessibilityRole="button"
              accessibilityLabel={describeStars(star)}
              accessibilityHint="Tap the same star again for half, and once more to clear"
              accessibilityState={{ selected: stars !== null && Math.ceil(stars) === star }}
              onPress={() =>
                onChange({ stars: stars === star ? star - 0.5 : stars === star - 0.5 ? null : star })
              }
              style={styles.star}>
              <Star filled={Math.max(0, Math.min(1, (stars ?? 0) - star + 1))} />
            </Pressable>
          ))}
        </View>
        <AppText variant="small" accessibilityLiveRegion="polite">
          {stars === null ? 'Not rated' : describeStars(stars)}
        </AppText>
      </View>
      {stars !== null && (
        <AppText variant="small">Tap the same star again for a half, then to clear.</AppText>
      )}
      {finishedOn && <AppText variant="small">{`Finished on ${formatDate(finishedOn)}`}</AppText>}
      {review && <AppText>{review}</AppText>}
      {known && !hidesProgress && (
        <AppText variant="small">
          {`Your to-dos: ${known.percent}% done${known.left > 0 ? `, without ${known.left} that ${known.left === 1 ? 'has' : 'have'} no total` : ''}`}
        </AppText>
      )}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            label={
              story === null && overall === null && !review && !hidesProgress && !finishedOn
                ? '+ Progress'
                : 'Change'
            }
            kind="quiet"
            small
            accessibilityLabel="Change progress and review"
            onPress={() => router.push({ pathname: '/game/[id]/rating', params: { id: game.id } })}
          />
        </View>
        <AchievementsLine game={game} onOpen={onAchievements} />
      </View>
    </Panel>
  );
}

/** Rows of a star in squares: where each one starts and how long it is. */
const starRows = [
  [5, 1],
  [5, 1],
  [4, 3],
  [0, 11],
  [1, 9],
  [2, 7],
  [2, 7],
  [1, 9],
  [1, 3],
  [0, 2],
] as const;

function Star({ filled }: { filled: number }) {
  const { colors } = useTheme();
  const edge = filled * 11;
  // The last two rows are the two feet, so they are drawn twice.
  const parts = starRows.flatMap(([x, width], y) =>
    y < 8
      ? [{ x, y, width }]
      : [
          { x, y, width },
          { x: 11 - x - width, y, width },
        ],
  );
  return (
    <Svg width={33} height={30} viewBox="0 0 11 10">
      {parts.map(({ x, y, width }) => {
        const lit = Math.max(0, Math.min(width, edge - x));
        return [
          <Rect
            key={`${x}/${y}`}
            x={x}
            y={y}
            width={width}
            height={1.02}
            fill={colors.line}
            opacity={0.25}
          />,
          lit > 0 && (
            <Rect key={`${x}/${y}/lit`} x={x} y={y} width={lit} height={1.02} fill={colors.accent} />
          ),
        ];
      })}
    </Svg>
  );
}

const styles = StyleSheet.create({
  bar: { gap: space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.sm,
  },
  stars: { flexDirection: 'row' },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
