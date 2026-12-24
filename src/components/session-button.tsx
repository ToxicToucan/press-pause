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
import { MemoButton } from './memo-button';
import { StartMark } from './pause-mark';
import { sessionWords } from './session-words';
import { openTime, useSessionClock } from './timer';
import { badgeOverhang, TimerBadge } from './timer-badge';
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

type Props = { game: Pick<Game, 'id' | 'title'>; small?: boolean; memo?: boolean };

/**
 * Let's play! until a session is on. Then the same button is the timer: tap it anywhere to pause and
 * unpause, or hold it to correct the time. I'm done sits beside it, and with `memo` the microphone.
 * VoiceOver says what a tap does and which session it is. Without a clock there is only I'm done.
 */
export function SessionButtons({ game: { id, title }, small, memo }: Props) {
  const session = useSessionClock(id);
  const { pause, resume } = usePauseSession();
  const endSession = useEndSession();
  const [failed, setFailed] = useState(false);
  // With large text they go under each other, so the words stay on one line. The microphone still fits.
  const large = useWindowDimensions().fontScale > 1.2;
  if (!session) return null;

  const attempt = (save: Promise<unknown>) => {
    buzz('tick');
    setFailed(false);
    save.catch(() => setFailed(true));
  };
  const { state, clock } = session;
  const main = {
    // The last note and the goals come first. The timer starts from there.
    none: {
      label: sessionWords.start,
      about: `${sessionWords.start} Start a session of ${title}`,
      press: () => startSession(id),
    },
    playing: {
      label: clock,
      about: `${sessionWords.pause}. Pause the session of ${title}`,
      press: () => attempt(pause(id)),
    },
    paused: {
      label: clock,
      about: `${sessionWords.resume}. Resume the session of ${title}`,
      press: () => attempt(resume(id)),
    },
    forgotten: {
      label: 'Still playing?',
      about: `Still playing? Check the time of ${title}`,
      press: () => openTime(id),
    },
    untimed: null,
  }[state];
  return (
    <>
      {main && (
        <View style={[styles.timer, large && !(memo && state === 'none') && styles.wide]}>
          <TourSpot step={['play', 'pause']} gameId={id}>
            <Button
              label={main.label}
              accessibilityLabel={state === 'none' ? main.about : `${main.about}. This session ${clock}`}
              // Filled in while the timer runs, plain while it is paused.
              kind={state === 'paused' ? 'quiet' : 'primary'}
              small={small}
              icon={state === 'none' ? (color: string) => <StartMark height={16} color={color} /> : undefined}
              badge={state !== 'none' && <TimerBadge paused={state === 'paused'} />}
              // The part of the badge that sticks out can be tapped too.
              hitSlop={state === 'none' ? undefined : { top: badgeOverhang, left: badgeOverhang }}
              accessibilityHint="Hold it to change the time"
              onPress={main.press}
              onLongPress={() => openTime(id)}
            />
          </TourSpot>
        </View>
      )}
      {state !== 'none' && (
        <View style={styles.button}>
          <TourSpot step="done" gameId={id}>
            <Button
              label={sessionWords.end}
              accessibilityLabel={`${sessionWords.end}. End the session of ${title}`}
              kind={state === 'untimed' ? 'primary' : 'outline'}
              small={small}
              onPress={() => void endSession(id)}
            />
          </TourSpot>
        </View>
      )}
      {memo && <MemoButton game={id} title={title} />}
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
  // The same widths whatever the words are.
  button: { flexGrow: 1, flexBasis: '30%' },
  // The timer is the one that gets tapped most.
  timer: { flexGrow: 2, flexBasis: '40%' },
  wide: { flexBasis: '100%' },
  problem: { flexBasis: '100%' },
});
