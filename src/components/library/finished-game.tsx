/** What is said when a game is finished, with the level it brought. */

import { StyleSheet, View } from 'react-native';

import { describeNext, levelFor, unlockedAt, type Look } from '@/domain/app/player';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { LevelBar, PlayerPicture } from '@/components/player/player-picture';

const isNewLevel = (count: number) => levelFor(count).into === 0;

/** What a finished game did, in words. */
export function sayFinished(count: number): string {
  if (!isNewLevel(count)) return `${describeNext(count)}.`;
  const { level } = levelFor(count);
  const unlocked = unlockedAt(level);
  return [`Level ${level}!`, unlocked.length > 0 && `New: ${unlocked.join(', ')}.`].filter(Boolean).join(' ');
}

/** The message after finishing a game, with the player and the level bar. */
export function FinishedGame({ message, count, look }: { message: string; count: number; look: Look }) {
  const isNew = isNewLevel(count);
  const { level } = levelFor(count);
  const unlocked = unlockedAt(level);
  return (
    <View style={styles.row}>
      <PlayerPicture look={look} pose={isNew ? 'cheer' : 'stand'} dot={5 / 3} />
      <View style={styles.words}>
        {isNew && (
          <AppText variant="cardTitle" tone="onSelected">
            {`Level ${level}!`}
          </AppText>
        )}
        <AppText tone="onSelected" numberOfLines={3}>
          {message}
        </AppText>
        <LevelBar count={count} isFull={isNew} />
        {isNew ? (
          unlocked.length > 0 && <AppText tone="onSelected">{`New: ${unlocked.join(', ')}`}</AppText>
        ) : (
          <AppText tone="onSelected">{describeNext(count)}</AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1, gap: space.xs },
});
