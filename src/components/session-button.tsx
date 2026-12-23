import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { useEndSession } from './end-session';
import { openGame } from './game-card';
import { PauseMark, StartMark } from './pause-mark';
import { openTime, useSessionClock } from './timer';
import { useUndo } from './undo';

export const startSession = (id: string) => router.push({ pathname: '/game/[id]/start', params: { id } });

/** Turns the timer of an open session off and on. Neither one ends the session. */
export function usePauseSession() {
  const { playTime } = useJournal();
  const offer = useUndo();
  return {
    pause: (id: string) => playTime.pause(id),
    resume: async (id: string) => {
      const result = await playTime.start(id);
      if (!result.started) {
        openTime(result.forgotten.gameId);
      } else if (result.paused) {
        const { gameId: other, title } = result.paused;
        offer(`Paused ${title}`, async () => openGame(other), 'Open');
      }
    },
  };
}

type Props = { game: Pick<Game, 'id' | 'title'>; small?: boolean };

/**
 * One button that goes from Start to Pause to Resume. End session sits beside it
 * while a session is open, and so do its goals.
 */
export function SessionButtons({ game: { id, title }, small }: Props) {
  const session = useSessionClock(id);
  const { pause, resume } = usePauseSession();
  const endSession = useEndSession();
  const [failed, setFailed] = useState(false);
  if (!session) return null;

  const attempt = (save: Promise<unknown>) => {
    setFailed(false);
    save.catch(() => setFailed(true));
  };
  const { state, goals } = session;
  const main = {
    // The last note and the goals come first. The timer starts from there.
    none: { label: 'Start session', about: `Start a session of ${title}`, press: () => startSession(id) },
    playing: {
      label: 'Pause session',
      about: `Pause the session of ${title}`,
      press: () => attempt(pause(id)),
    },
    paused: {
      label: 'Resume session',
      about: `Resume the session of ${title}`,
      press: () => attempt(resume(id)),
    },
    forgotten: { label: 'Check the time', about: `Check the time of ${title}`, press: () => openTime(id) },
  }[state];
  const isOn = state === 'playing' || state === 'forgotten';
  return (
    <>
      <View style={styles.button}>
        <Button
          label={main.label}
          accessibilityLabel={main.about}
          small={small}
          icon={(color) =>
            isOn ? <PauseMark height={16} color={color} /> : <StartMark height={16} color={color} />
          }
          onPress={main.press}
        />
      </View>
      {state !== 'none' && (
        <>
          <View style={styles.button}>
            <Button
              label="End session"
              accessibilityLabel={`End the session of ${title}`}
              kind="outline"
              small={small}
              onPress={() => void endSession(id)}
            />
          </View>
          <View style={styles.button}>
            <Button
              label={goals.length > 0 ? `Goals ${goals.length}` : 'Goals'}
              accessibilityLabel={`Goals for this session of ${title}`}
              kind="quiet"
              small={small}
              onPress={() => startSession(id)}
            />
          </View>
        </>
      )}
      {failed && (
        <AppText variant="small" tone="danger" accessibilityLiveRegion="polite" style={styles.problem}>
          That didn&apos;t save. Try again.
        </AppText>
      )}
    </>
  );
}

/** Buttons that share a row and move to the next line when they run out of room. */
export const buttonRow = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
}).row;

const styles = StyleSheet.create({
  button: { flexGrow: 1 },
  problem: { flexBasis: '100%' },
});
