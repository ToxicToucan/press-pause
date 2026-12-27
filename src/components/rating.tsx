import { StyleSheet, View } from 'react-native';

import { formatDate } from '@/domain/dates';
import { knownProgress } from '@/domain/known-progress';
import { describeStars, type Game, type GameStatus } from '@/domain/game';
import { toWords } from '@/domain/markdown';
import { thoughtKinds } from '@/domain/review';
import { useEntries, useThoughts } from '@/state/journal-provider';
import { space } from '@/theme';

import { AchievementsLine } from './achievements';
import { AppText } from './app-text';
import { Button } from './button';
import { LinkRow } from './link-row';
import { Panel } from './panel';
import { ProgressBar } from './progress-bar';
import { Stars } from './stars';
import { openRating, openRead, sendToFriend, writeThought } from './world-links';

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
  const change = () => openRating(game.id);
  return (
    <Panel
      label="Progress and rating"
      menu={[
        { label: 'Change', onPress: change },
        { label: 'Send to a friend', onPress: () => sendToFriend(game.id) },
      ]}>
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
      {finishedOn && (
        <AppText variant="small">{`Finished ${finishedOn.length === 10 ? 'on' : 'in'} ${formatDate(finishedOn)}`}</AppText>
      )}
      {review && (
        <>
          <AppText>{toWords(review)}</AppText>
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              label="Listen"
              kind="quiet"
              small
              accessibilityLabel="Listen to your review"
              onPress={() => openRead({ id: game.id, about: 'review', play: 'yes' })}
            />
          </View>
        </>
      )}
      {thoughts && thoughts.length > 0 && (
        <View>
          {thoughts.map(({ id, kind, day, text }) => (
            <LinkRow
              key={id}
              label={`${thoughtKinds[kind]}, ${formatDate(day)}`}
              about={toWords(text)}
              onPress={() => openRead({ id: game.id, thought: id })}
            />
          ))}
        </View>
      )}
      {known && !hidesProgress && (
        <AppText variant="small">
          {`To-dos: ${known.percent}% done${known.left > 0 ? `. ${known.left} without an end number ${known.left === 1 ? "isn't" : "aren't"} counted.` : ''}`}
        </AppText>
      )}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            label={isBlank ? '+ Progress' : 'Edit'}
            kind="quiet"
            small
            accessibilityLabel="Change progress and review"
            onPress={change}
          />
        </View>
        <View style={styles.action}>
          <Button label="+ Thoughts" kind="quiet" small onPress={() => writeThought(game.id)} />
        </View>
        <View style={styles.action}>
          <Button
            label="Send to a friend"
            kind="quiet"
            small
            accessibilityHint="Makes a picture of how far you are. You see it first."
            onPress={() => sendToFriend(game.id)}
          />
        </View>
        <AchievementsLine game={game} onOpen={onAchievements} />
      </View>
    </Panel>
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
});
