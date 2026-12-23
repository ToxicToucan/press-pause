import { router } from 'expo-router';
import { use, useSyncExternalStore } from 'react';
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
import { useCoverGlow, usePlayTime } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';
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

/** Whether a session is on, its time and the total, in one line. Tap it to correct the time. */
export function Timer({ gameId }: { gameId: string }) {
  const styles = useStyles(makeStyles);
  const { colors, status } = useTheme();
  const glows = useCoverGlow();
  const inside = use(InsideWindow);
  const session = useSessionClock(gameId);
  if (!session) return <View style={styles.empty} />;

  const { state, clock, total, isLit } = session;
  const isOn = state === 'playing' || state === 'forgotten';
  // The strip is in the theme's own colors, so it says the same with the glow turned off.
  const tone = isOn ? 'onAccent' : 'onHeader';
  // The colors the Library has for Playing and On hold. The words say the same.
  const frame = isOn ? status.playing.fill : state === 'paused' ? status.onHold.fill : null;
  return (
    <InsideWindow value={inside || state !== 'none'}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          state === 'none' ? `Total ${total}` : `${words[state]}. This session ${clock}. Total ${total}`
        }
        accessibilityHint="Opens it to correct the time"
        onPress={() => openTime(gameId)}
        style={({ pressed }) => [
          styles.timer,
          state !== 'none' && styles.framed,
          frame && { borderColor: frame, boxShadow: glows ? `0 0 12px 1px ${frame}8c` : undefined },
          pressed && styles.pressed,
        ]}>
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
        <View style={[styles.times, state === 'none' && styles.alone]}>
          {state !== 'none' && (
            <AppText variant="control" numberOfLines={1} style={styles.clock}>
              {clock}
            </AppText>
          )}
          <AppText variant="small" numberOfLines={1}>
            {`Total ${total}`}
          </AppText>
        </View>
      </Pressable>
    </InsideWindow>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    empty: { minHeight: 44 },
    timer: {
      minHeight: 44,
      flexDirection: 'row',
    },
    framed: { borderWidth, backgroundColor: colors.surface },
    state: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: space.sm,
      backgroundColor: colors.header,
    },
    stateOn: { backgroundColor: colors.accent },
    // With large text the total goes under the clock.
    times: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      alignContent: 'center',
      justifyContent: 'space-between',
      columnGap: space.sm,
      paddingHorizontal: space.sm,
      paddingVertical: space.xs,
    },
    alone: { paddingHorizontal: 0 },
    clock: { fontVariant: ['tabular-nums'] },
    pressed: { opacity: 0.6 },
  });
