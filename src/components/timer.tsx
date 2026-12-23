import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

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
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';
import { PauseMark } from './pause-mark';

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
    goals: time.sitting?.goalIds ?? [],
    clock: describeClock(sittingLength(time, now)),
    /** On for one second and off for the next. */
    isLit: Math.floor(now / 1000) % 2 === 0,
    total: describePlayTime(toMinutes(totalLength(time, now))),
  };
}

let reducesMotion = false;
const watchMotion = (changed: () => void) => {
  const set = (next: boolean) => {
    if (next === reducesMotion) return;
    reducesMotion = next;
    changed();
  };
  AccessibilityInfo.isReduceMotionEnabled().then(set, () => undefined);
  const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
  return () => listener.remove();
};

/** The light of a session that is on. It blinks with the clock, or stays lit with Reduce Motion. */
export function SessionLight({ isLit, color }: { isLit: boolean; color: string }) {
  const steady = useSyncExternalStore(watchMotion, () => reducesMotion);
  return (
    <View
      style={{
        width: 10,
        height: 10,
        borderWidth,
        borderColor: color,
        backgroundColor: isLit || steady ? color : 'transparent',
      }}
    />
  );
}

const words = { playing: 'Session on', paused: 'Paused', forgotten: 'Still playing?' };

/** This session's time and the total, under a line that says whether it is on. Tap it to correct them. */
export function Timer({ gameId }: { gameId: string }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const session = useSessionClock(gameId);
  if (!session) return <View style={styles.empty} />;

  const { state, clock, total, isLit } = session;
  const isOn = state === 'playing' || state === 'forgotten';
  const tone = isOn ? 'onAccent' : 'onHeader';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        state === 'none' ? `Total ${total}` : `${words[state]}. This session ${clock}. Total ${total}`
      }
      accessibilityHint="Opens it to correct the time"
      onPress={() => openTime(gameId)}
      style={({ pressed }) => [styles.timer, isOn && styles.on, pressed && styles.pressed]}>
      {state !== 'none' && (
        <View style={[styles.state, isOn && styles.stateOn]}>
          {isOn ? (
            <SessionLight isLit={isLit} color={colors[tone]} />
          ) : (
            <PauseMark height={12} color={colors[tone]} />
          )}
          <AppText variant="small" bold tone={tone} numberOfLines={1}>
            {words[state]}
          </AppText>
        </View>
      )}
      <View style={styles.times}>
        {state !== 'none' && (
          <AppText variant="control" numberOfLines={1} style={styles.clock}>
            {clock}
          </AppText>
        )}
        <AppText variant="small" numberOfLines={1}>{`Total ${total}`}</AppText>
      </View>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    empty: { minHeight: 44 },
    timer: {
      alignSelf: 'flex-start',
      minHeight: 44,
      maxWidth: '100%',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    on: { borderColor: colors.accent },
    state: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: 10,
      paddingVertical: 2,
      backgroundColor: colors.header,
    },
    stateOn: { backgroundColor: colors.accent },
    times: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: space.md,
      paddingHorizontal: 10,
      paddingVertical: space.xs,
    },
    clock: { fontVariant: ['tabular-nums'] },
    pressed: { opacity: 0.6 },
  });
