import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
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
import { usePlayTime } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme } from '@/theme';

import { AppText } from './app-text';
import { useHold } from './box-context';
import { PauseMark, StartMark } from './pause-mark';

export const openTime = (id: string) => router.push({ pathname: '/game/[id]/time', params: { id } });

const everySecond = (tick: () => void) => {
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
};
const never = () => () => undefined;
const thisSecond = () => Math.floor(Date.now() / 1000) * 1000;

/** The time in whole seconds. Draws again every second only while `ticking`. */
const useNow = (ticking: boolean) => useSyncExternalStore(ticking ? everySecond : never, thisSecond);

/** Where a game's session stands. `forgotten` means the timer was left on for hours. */
export type SessionState = 'none' | 'playing' | 'paused' | 'forgotten';

/** The session of a game and its clock, kept up to date. Undefined while it loads. */
export function useSessionClock(gameId: string) {
  const time = usePlayTime(gameId);
  const running = time ? runningPlay(time) : null;
  const now = useNow(running !== null);
  if (!time) return undefined;
  const state: SessionState = running
    ? isForgotten(running, now)
      ? 'forgotten'
      : 'playing'
    : time.sitting
      ? 'paused'
      : 'none';
  return {
    state,
    clock: describeClock(sittingLength(time, now)),
    total: describePlayTime(toMinutes(totalLength(time, now))),
  };
}

/**
 * Whether a session is on, in the theme's own colors: filled in while it plays, plain while paused.
 */
export function StateIcon({ state }: { state: Exclude<SessionState, 'none'> }) {
  const { colors } = useTheme();
  const paused = state === 'paused';
  const ink = paused ? colors.onSurfaceRaised : colors.onAccent;
  return (
    <View
      style={{
        width: 26,
        height: 26,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth,
        borderColor: colors.line,
        backgroundColor: paused ? colors.surfaceRaised : colors.accent,
      }}>
      {paused ? <PauseMark height={16} color={ink} /> : <StartMark height={16} color={ink} />}
    </View>
  );
}

/** All the time in a game, in one line. Tap it to correct the time, of this session too. */
export function TotalTime({ gameId }: { gameId: string }) {
  const hold = useHold();
  const styles = useStyles(makeStyles);
  const session = useSessionClock(gameId);
  if (!session) return <View style={styles.total} />;
  return (
    <Pressable
      onLongPress={hold}
      accessibilityRole="button"
      accessibilityLabel={`Total ${session.total}`}
      accessibilityHint="Opens it to change the time"
      onPress={() => openTime(gameId)}
      style={({ pressed }) => [styles.total, pressed && styles.pressed]}>
      <AppText variant="small" numberOfLines={1}>
        {`Total ${session.total}`}
      </AppText>
      <AppText variant="small" tone="link">
        Change
      </AppText>
    </Pressable>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    total: {
      minHeight: 44,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      alignContent: 'center',
      columnGap: space.md,
    },
    pressed: { opacity: 0.6 },
  });
