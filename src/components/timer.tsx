import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  describeClock,
  isForgotten,
  runningPlay,
  sittingLength,
  toMinutes,
  totalLength,
} from '@/domain/play-time';
import { describePlayTime } from '@/domain/session';
import { useJournal, usePlayTime } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { useEndSession } from './end-session';
import { openGame } from './game-card';
import { PauseMark, StartMark } from './pause-mark';
import { useUndo } from './undo';

export const openTime = (id: string) => router.push({ pathname: '/game/[id]/time', params: { id } });

const everySecond = (tick: () => void) => {
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
};
const never = () => () => undefined;
const thisSecond = () => Math.floor(Date.now() / 1000) * 1000;

/** The time in whole seconds. Draws again every second only while `ticking`. */
const useNow = (ticking: boolean) => useSyncExternalStore(ticking ? everySecond : never, thisSecond);

/** Start, Pause or Resume, this session's time and the total. Tap the times to correct them. */
export function Timer({ gameId }: { gameId: string }) {
  const { playTime } = useJournal();
  const time = usePlayTime(gameId);
  const offer = useUndo();
  const endSession = useEndSession();
  const [failed, setFailed] = useState(false);
  const running = time ? runningPlay(time) : null;
  const now = useNow(running !== null);
  if (!time) return <View style={styles.timer} />;

  const forgotten = running !== null && isForgotten(running, now);
  const clock = describeClock(sittingLength(time, now));
  const canResume = !running && time.sitting !== null;
  const start = canResume ? 'Resume' : 'Start';
  const total = describePlayTime(toMinutes(totalLength(time, now)));

  async function press() {
    if (!time) return;
    setFailed(false);
    try {
      if (running) {
        await playTime.pause(gameId);
        offer(
          `Paused at ${describeClock(sittingLength(time, Date.now()))}`,
          () => endSession(gameId),
          'End session',
        );
        return;
      }
      const result = await playTime.start(gameId);
      if (!result.started) {
        openTime(result.forgotten.gameId);
      } else if (result.paused) {
        const { gameId: other, title } = result.paused;
        offer(`Paused ${title}`, async () => openGame(other), 'Open');
      }
    } catch {
      setFailed(true);
    }
  }

  const times = failed ? "That didn't save" : forgotten ? 'Still playing?' : clock;
  return (
    <View style={styles.timer}>
      <Button
        label={forgotten ? 'Check' : running ? 'Pause' : start}
        small
        icon={(color) =>
          running ? <PauseMark height={16} color={color} /> : <StartMark height={16} color={color} />
        }
        accessibilityLabel={
          forgotten ? 'Check the timer' : running ? 'Pause the timer' : `${start} the timer`
        }
        onPress={forgotten ? () => openTime(gameId) : press}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`This session ${times}. Total ${total}`}
        accessibilityHint="Opens it to correct the time"
        onPress={() => openTime(gameId)}
        style={({ pressed }) => [styles.times, pressed && styles.pressed]}>
        <AppText variant="control" numberOfLines={1} style={styles.clock}>
          {times}
        </AppText>
        <AppText variant="small" numberOfLines={1}>{`Total ${total}`}</AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // With large text the times go under the button instead of squeezing it.
  timer: { minHeight: 46, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md },
  times: { minHeight: 44, justifyContent: 'center', flexShrink: 1 },
  clock: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});
