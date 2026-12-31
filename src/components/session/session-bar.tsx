/** The bar that says a session is running, on pages that don't show it themselves. */

import { router, usePathname } from 'expo-router';
import { use, useMemo, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { canDictate } from '@/state/dictation';
import { buzz } from '@/state/haptics';
import { useRunningGame } from '@/state/records';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { TabbedScreen, useScreenInsets } from '@/theme/layout';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { openGame } from '@/components/library/game-card';
import { startMemo } from '@/components/writing/memo-button';
import { MicIcon } from '@/components/writing/mic-icon';
import { SlidingTextOverPages } from '@/components/ui/sliding-text';
import { sessionBarHeight, useUndo } from '@/components/ui/undo';

import { PauseMark } from './pause-mark';
import { usePauseSession } from './session-button';
import { sessionWords } from './session-words';
import { useSessionOnTabs } from './shown-session';
import { openTime, StateIcon, useSessionClock } from './timer';

/** Says that a session is on, on pages without its clock. Tap it to go to the game. */
function SessionBar({ gameId, title }: { gameId: string; title: string }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const path = usePathname();
  const offer = useUndo();
  const session = useSessionClock(gameId);
  const { pause, resume } = usePauseSession();
  if (!session || session.state === 'none' || session.state === 'untimed') return null;

  // A timer that has run very long was probably forgotten. Then the bar asks instead of counting on.
  const { state, clock } = session;
  const forgotten = state === 'forgotten';
  const page = `/game/${gameId}`;
  const open = () =>
    // Its own pages go back to it. From anywhere else it opens on top.
    path.startsWith(`${page}/`)
      ? router.dismissTo({ pathname: '/game/[id]', params: { id: gameId } })
      : openGame(gameId);
  const press = () => {
    if (forgotten) {
      openTime(gameId);
      return;
    }
    buzz('tick');
    pause(gameId).then(
      () => offer(`Paused ${title}`, () => resume(gameId), sessionWords.resume),
      () => offer("That didn't save", () => pause(gameId), 'Try again'),
    );
  };
  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Session on, ${title}, ${clock}`}
        accessibilityHint="Opens the game"
        onPress={open}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <StateIcon state={state} />
        <SlidingTextOverPages variant="small" tone="text" style={styles.title}>
          {title}
        </SlidingTextOverPages>
        <AppText variant="small" tone="text" style={styles.clock}>
          {forgotten ? 'Still playing?' : clock}
        </AppText>
      </Pressable>
      {canDictate && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Voice memo for ${title}`}
          onPress={() => startMemo(gameId)}
          style={({ pressed }) => [styles.memo, pressed && styles.pressed]}>
          <MicIcon color={colors.onSurfaceRaised} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={forgotten ? `Check the time of ${title}` : `Pause ${title}`}
        onPress={press}
        style={({ pressed }) => [styles.pause, pressed && styles.pressed]}>
        {forgotten ? (
          <AppText variant="control">?</AppText>
        ) : (
          <PauseMark height={16} color={colors.onSurfaceRaised} />
        )}
      </Pressable>
    </View>
  );
}

/** A page with the bar under it while a session is on. The page then ends at the bar. */
export function AboveSessionBar({ hiddenFor, children }: PropsWithChildren<{ hiddenFor?: string }>) {
  const running = useRunningGame();
  const insets = use(SafeAreaInsetsContext);
  const shown = running && running.gameId !== hiddenFor ? running : null;
  const inside = useMemo(() => (shown && insets ? { ...insets, bottom: 0 } : insets), [shown, insets]);
  return (
    <View style={styles.fill}>
      <SafeAreaInsetsContext value={inside}>
        <View style={styles.fill}>{children}</View>
      </SafeAreaInsetsContext>
      {shown && (
        <InsideWindow value={true}>
          <SessionBar gameId={shown.gameId} title={shown.title} />
        </InsideWindow>
      )}
    </View>
  );
}

/** The game in the bar of the main tabs. Home may show the same clock, and then there is no bar. */
function useTabsBar() {
  const running = useRunningGame();
  const onTabs = useSessionOnTabs();
  return running && running.gameId !== onTabs ? running : null;
}

/** The bar for the main tabs. It goes next to the tabs, so they stay put when it comes and goes. */
export function TabsSessionBar() {
  const shown = useTabsBar();
  return (
    shown && (
      <InsideWindow value={true}>
        <TabbedScreen value={true}>
          <SessionBar gameId={shown.gameId} title={shown.title} />
        </TabbedScreen>
      </InsideWindow>
    )
  );
}

/** One of the main tabs, which ends at the bar while there is one. */
export function AboveTabsBar({ children }: PropsWithChildren) {
  const shown = useTabsBar();
  const insets = use(SafeAreaInsetsContext);
  const inside = useMemo(() => (shown && insets ? { ...insets, bottom: 0 } : insets), [shown, insets]);
  return (
    <SafeAreaInsetsContext value={inside}>
      <TabbedScreen value={true}>{children}</TabbedScreen>
    </SafeAreaInsetsContext>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      borderTopWidth: borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
    open: {
      flex: 1,
      minHeight: sessionBarHeight - borderWidth,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingLeft: space.lg,
    },
    title: { flex: 1 },
    clock: { fontVariant: ['tabular-nums'] },
    memo: { width: 48, alignItems: 'center', justifyContent: 'center' },
    pause: { width: 60, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.6 },
  });
