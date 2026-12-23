import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { formatDate } from '@/domain/dates';
import { knownProgress } from '@/domain/known-progress';
import { describeStars, type Game, type GameStatus } from '@/domain/game';
import { thoughtKinds } from '@/domain/review';
import { useEntries, useThoughts } from '@/state/journal-provider';
import { space } from '@/theme';

import { AchievementsLine } from './achievements';
import { AppText } from './app-text';
import { Button } from './button';
import { LinkRow } from './link-row';
import { Panel } from './panel';
import { ProgressBar } from './progress-bar';
import { buttonRow } from './session-button';
import { Stars } from './stars';
import { writeThought } from './world-links';

type Props = {
  game: Game;
  onChange: (change: Partial<GameStatus>) => void;
  onAchievements: () => void;
};

/** How far along the game is and what the player thinks of it. All of it is optional. */
export function Rating({ game, onChange, onAchievements }: Props) {
  const { stars, partStars, story, overall, review, hidesProgress, finishedOn } = game;
  const thoughts = useThoughts(game.id);
  const known = knownProgress(useEntries(game.id) ?? []);
  const bars = [
    ['Story', story],
    ['Overall', overall],
  ] as const;
  const isBlank =
    story === null && overall === null && !review && !hidesProgress && !finishedOn && partStars.length === 0;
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
        <Stars value={stars} onChange={(next) => onChange({ stars: next })} />
        <AppText variant="small" accessibilityLiveRegion="polite">
          {stars === null ? 'Not rated' : describeStars(stars)}
        </AppText>
      </View>
      {stars !== null && (
        <AppText variant="small">Tap the same star again for a half, then to clear.</AppText>
      )}
      {partStars.map(({ name, stars: given }) => (
        <View key={name} style={styles.line}>
          <AppText>{name}</AppText>
          <AppText variant="small">{describeStars(given)}</AppText>
        </View>
      ))}
      {finishedOn && <AppText variant="small">{`Finished on ${formatDate(finishedOn)}`}</AppText>}
      {review && <AppText>{review}</AppText>}
      {thoughts && thoughts.length > 0 && (
        <View>
          {thoughts.map(({ id, kind, day, text }) => (
            <LinkRow
              key={id}
              label={`${thoughtKinds[kind]}, ${formatDate(day)}`}
              about={text}
              onPress={() => writeThought(game.id, id)}
            />
          ))}
        </View>
      )}
      <View style={buttonRow}>
        <View style={styles.button}>
          <Button
            label={isBlank ? 'Add progress or a review' : 'Change'}
            kind="quiet"
            accessibilityLabel="Change progress and review"
            onPress={() =>
              router.push({
                pathname: '/game/[id]/rating',
                params: { id: game.id },
              })
            }
          />
        </View>
        <View style={styles.button}>
          <Button label="+ Thoughts" kind="quiet" onPress={() => writeThought(game.id)} />
        </View>
      </View>
      {known && !hidesProgress && (
        <AppText variant="small">
          {`Your to-dos: ${known.percent}% done${known.left > 0 ? `, without ${known.left} that ${known.left === 1 ? 'has' : 'have'} no total` : ''}`}
        </AppText>
      )}
      <AchievementsLine game={game} onOpen={onAchievements} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  bar: { gap: space.xs },
  button: { flexGrow: 1, flexBasis: '40%' },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.sm,
  },
});
