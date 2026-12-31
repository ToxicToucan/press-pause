/** Progress and rating, on a game's page. */

import { StyleSheet, View } from 'react-native';

import { formatDate } from '@/domain/basics/dates';
import { knownProgress } from '@/domain/journal/known-progress';
import type { Game, GameStatus } from '@/domain/games/game';
import { toWords } from '@/domain/writing/markdown';
import { thoughtKinds } from '@/domain/games/review';
import { describeStars } from '@/domain/games/score';
import { useEntries, useThoughts } from '@/state/records';
import { space } from '@/theme';

import { AchievementsLine } from '@/components/journal/achievements';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { ProgressBar } from '@/components/ui/progress-bar';
import { RatingInput } from '@/components/library/rating-input';
import { ListenButton } from '@/components/listen/read-aloud';
import { openRating, openRead, sendToFriend, writeThought } from '@/components/journal/game-routes';

type Props = {
  game: Game;
  onChange: (change: Partial<GameStatus>) => void;
  onAchievements: () => void;
};

/** How far along the game is and what the player thinks of it. All of it is optional. */
export function Rating({ game, onChange, onAchievements }: Props) {
  const { rating, partRatings, story, overall, review, hidesProgress, finishedOn } = game;
  const thoughts = useThoughts(game.id);
  const known = knownProgress(useEntries(game.id) ?? []);
  const bars = [
    ['Story', story],
    ['Overall', overall],
  ] as const;
  // With nothing filled in, the button says what it would add instead of "Edit".
  const isBlank =
    story === null &&
    overall === null &&
    !review &&
    !hidesProgress &&
    !finishedOn &&
    partRatings.length === 0;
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
      <RatingInput value={rating} onChange={(next) => onChange({ rating: next })} />
      {partRatings.map(({ name, ...given }) => (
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
          <ListenButton
            about="your review"
            onPress={() => openRead({ id: game.id, about: 'review', play: 'yes' })}
          />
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
