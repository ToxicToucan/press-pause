import { router } from 'expo-router';
import { use, useSyncExternalStore } from 'react';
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
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';
import { useHold } from './box-context';
import { Pop } from './feel';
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
 * Playing in the theme's accent, paused in its quiet gray. The sign says which one it is, so color never
 * has to.
 */
export function StateIcon({ state }: { state: Exclude<SessionState, 'none'> }) {
  const { colors } = useTheme();
  const [fill, ink] =
    state === 'paused' ? [colors.textMuted, colors.surface] : [colors.accent, colors.onAccent];
  return (
    <View
      style={{
        width: 26,
        height: 26,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth,
        borderColor: colors.line,
        backgroundColor: fill,
      }}>
      {state === 'paused' ? <PauseMark height={16} color={ink} /> : <StartMark height={16} color={ink} />}
    </View>
  );
}

const words = { playing: 'Playing', paused: 'Paused', forgotten: 'Still playing?' };

/** Whether a session is on, its time and the total, in one line. Tap it to correct the time. */
export function Timer({ gameId }: { gameId: string }) {
  const hold = useHold();
  const styles = useStyles(makeStyles);
  const inside = use(InsideWindow);
  const session = useSessionClock(gameId);
  if (!session) return <View style={styles.empty} />;

  const { state, clock, total } = session;
  const isOn = state === 'playing' || state === 'forgotten';
  return (
    <InsideWindow value={inside || state !== 'none'}>
      <Pressable
        onLongPress={hold}
        accessibilityRole="button"
        accessibilityLabel={
          state === 'none' ? `Total ${total}` : `${words[state]}. This session ${clock}. Total ${total}`
        }
        accessibilityHint="Opens it to correct the time"
        onPress={() => openTime(gameId)}
        style={({ pressed }) => [styles.timer, state !== 'none' && styles.framed, pressed && styles.pressed]}>
        <View style={state !== 'none' && styles.icon}>
          <Pop value={state} behind="none">
            {state !== 'none' && <StateIcon state={state} />}
          </Pop>
        </View>
        {state !== 'none' && (
          <>
            {/* In the theme's own colors for on and off. */}
            <View style={[styles.state, isOn && styles.stateOn]}>
              <AppText variant="small" bold tone={isOn ? 'onAccent' : 'onHeader'} numberOfLines={1}>
                {words[state]}
              </AppText>
            </View>
          </>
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
    framed: { borderWidth, borderColor: colors.line, backgroundColor: colors.surface },
    icon: { justifyContent: 'center', paddingHorizontal: space.sm },
    state: {
      justifyContent: 'center',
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
