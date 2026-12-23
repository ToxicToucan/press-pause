import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Game } from '@/domain/game';
import { buzz } from '@/state/feel';
import { useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { useEndSession } from './end-session';
import { openGame } from './game-card';
import { PauseMark, StartMark } from './pause-mark';
import { sessionWords } from './session-words';
import { openTime, useSessionClock } from './timer';
import { TourSpot } from './tour-spot';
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
 * One button that goes from Let's play to Press Pause to Unpause. I'm done sits beside it while a
 * session is open. VoiceOver says which session.
 */
export function SessionButtons({ game: { id, title }, small }: Props) {
  const session = useSessionClock(id);
  const { pause, resume } = usePauseSession();
  const endSession = useEndSession();
  const [failed, setFailed] = useState(false);
  // With large text they go under each other, so the words stay on one line.
  const large = useWindowDimensions().fontScale > 1.2;
  const button = [styles.button, large && styles.wide];
  if (!session) return null;

  const attempt = (save: Promise<unknown>) => {
    setFailed(false);
    save.catch(() => setFailed(true));
  };
  const { state } = session;
  const main = {
    // The last note and the goals come first. The timer starts from there.
    none: {
      label: sessionWords.start,
      about: `${sessionWords.start} Start a session of ${title}`,
      press: () => startSession(id),
    },
    playing: {
      label: sessionWords.pause,
      about: `${sessionWords.pause}. Pause the session of ${title}`,
      press: () => {
        buzz('tick');
        attempt(pause(id));
      },
    },
    paused: {
      label: sessionWords.resume,
      about: `${sessionWords.resume}. Resume the session of ${title}`,
      press: () => {
        buzz('tick');
        attempt(resume(id));
      },
    },
    forgotten: { label: 'Check time', about: `Check the time of ${title}`, press: () => openTime(id) },
  }[state];
  const isOn = state === 'playing' || state === 'forgotten';
  return (
    <>
      <View style={button}>
        <TourSpot step={['play', 'pause']} gameId={id}>
          <Button
            label={main.label}
            accessibilityLabel={main.about}
            small={small}
            icon={(color) =>
              isOn ? <PauseMark height={16} color={color} /> : <StartMark height={16} color={color} />
            }
            onPress={main.press}
          />
        </TourSpot>
      </View>
      {state !== 'none' && (
        <>
          <View style={button}>
            <TourSpot step="done" gameId={id}>
              <Button
                label={sessionWords.end}
                accessibilityLabel={`${sessionWords.end}. End the session of ${title}`}
                kind="outline"
                small={small}
                onPress={() => void endSession(id)}
              />
            </TourSpot>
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
  // The same width whatever the words are.
  button: { flexGrow: 1, flexBasis: '40%' },
  wide: { flexBasis: '100%' },
  problem: { flexBasis: '100%' },
});
