/** The clock of a session, the total time, and adding time by hand. */

import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/basics/dates';
import {
  describeClock,
  isForgotten,
  runningPlay,
  sittingLength,
  toMinutes,
  totalLength,
} from '@/domain/sessions/play-time';
import { describePlayTime } from '@/domain/sessions/session';
import { useTimed } from '@/state/preferences';
import { usePlayTime } from '@/state/records';
import { useToday } from '@/state/today';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useHold } from '@/components/page/box-context';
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

/**
 * Where a game's session stands. `forgotten` means the timer was left on for hours, and `untimed`
 * is a session without a clock, for players who turned it off in Options.
 */
type SessionState = 'none' | 'playing' | 'paused' | 'forgotten' | 'untimed';

/** The session of a game and its clock, kept up to date. Undefined while it loads. */
export function useSessionClock(gameId: string) {
  const time = usePlayTime(gameId);
  const timed = useTimed();
  const running = time ? runningPlay(time) : null;
  const now = useNow(running !== null);
  if (!time || timed === undefined) return undefined;
  const state: SessionState = running
    ? isForgotten(running, now)
      ? 'forgotten'
      : 'playing'
    : time.sitting
      ? timed
        ? 'paused'
        : 'untimed'
      : 'none';
  const total = toMinutes(totalLength(time, now));
  return {
    state,
    clock: describeClock(sittingLength(time, now)),
    total: describePlayTime(total),
    hasTime: total > 0,
  };
}

/**
 * Whether a session is on, in the theme's own colors: filled in while it plays, plain while paused.
 */
export function StateIcon({ state }: { state: Exclude<SessionState, 'none' | 'untimed'> }) {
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

/** All the time in a game, as a quiet line under its title. Tap it to correct the time. */
export function TotalTime({
  gameId,
  last,
  tone,
}: {
  gameId: string;
  /** When it was played last, which says nothing new during a session. */
  last?: string | null;
  tone?: 'onBackground';
}) {
  const session = useSessionClock(gameId);
  const now = useToday();
  if (!session?.hasTime) return null;
  const words =
    last && session.state === 'none'
      ? `${session.total} · last played ${describeDay(last, now).toLowerCase()}`
      : `${session.total} played`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={words}
      accessibilityHint="Opens it to change the time"
      // One line of text is low for a finger.
      hitSlop={{ top: 8, bottom: 16, right: 16 }}
      onPress={() => openTime(gameId)}
      style={({ pressed }) => [styles.total, pressed && styles.pressed]}>
      <AppText variant="small" tone={tone}>
        {words}
      </AppText>
    </Pressable>
  );
}

/** For Details, where time from before the app can be filled in. Gone once there is some. */
export function AddTime({ gameId }: { gameId: string }) {
  const hold = useHold();
  const session = useSessionClock(gameId);
  if (!session || session.hasTime) return null;
  return (
    <Pressable
      onLongPress={hold}
      accessibilityRole="button"
      accessibilityLabel="Add the time you played"
      onPress={() => openTime(gameId)}
      style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
      <AppText variant="small">Time played</AppText>
      <AppText tone="link">Add</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  total: { alignSelf: 'flex-start', marginTop: space.xs },
  add: { minHeight: 44 },
  pressed: { opacity: 0.6 },
});
