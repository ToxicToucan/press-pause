/** Start session, Press Pause, Unpause and I'm done. */

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { describeBreak } from '@/domain/basics/dates';
import type { Game } from '@/domain/games/game';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { usePcGame } from '@/state/pc-games';
import type { Goals } from '@/storage/entries';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { openGame } from '@/components/library/game-card';
import { MemoButton } from '@/components/writing/memo-button';
import { TourSpot } from '@/components/tour/tour-spot';
import { useUndo } from '@/components/ui/undo';

import { useEndSession } from './end-session';
import { StartMark } from './pause-mark';
import { openWelcomeBack } from './session-list';
import { sessionWords } from './session-words';
import { openTime, useSessionClock } from './timer';
import { badgeOverhang, TimerBadge } from './timer-badge';

/** Where to-dos are picked as goals and new ones are written. */
export const openGoals = (id: string) => router.push({ pathname: '/game/[id]/goals', params: { id } });

/**
 * Starts a session and does nothing else, as the owner asked. After weeks away the message leads to
 * Welcome back. Says whether it started: another game's timer can have been left on for hours.
 */
export function useStartSession() {
  const { games, playTime } = useJournal();
  const offer = useUndo();
  return async (id: string, goals?: Goals, draft?: string): Promise<boolean> => {
    const game = await games.find(id);
    const result = await playTime.start(id, goals, draft);
    if (!result.started) {
      openTime(result.forgotten.gameId);
      return false;
    }
    buzz('done');
    if (!game) return true;
    const { paused } = result;
    const also = paused ? `. Paused ${paused.title}` : '';
    const away = !goals && game.lastPlayedAt ? describeBreak(game.lastPlayedAt, new Date()) : null;
    const catchUp = async () => openWelcomeBack(id);
    // A game that was put aside is being played again.
    if (game.playState === 'onHold') {
      try {
        await games.setStatus(id, { playState: 'playing' });
        offer(
          `${game.title}: Playing${also}${away ? `. It's been ${away}` : ''}`,
          () => games.undoState(id, 'onHold'),
          away ? { open: catchUp } : undefined,
        );
        return true;
      } catch {
        // The session is on, and the status can still be changed by hand.
      }
    }
    if (away) offer(`It's been ${away}${also}`, catchUp, 'Catch up');
    else if (paused) offer(`Paused ${paused.title}`, async () => openGame(paused.gameId), 'Open');
    return true;
  };
}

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
 * Start session until one is on. Then the same button is the timer: tap it anywhere to pause and
 * unpause, or hold it to correct the time. I'm done sits beside it, and with `memo` the microphone.
 * On a PC that knows its program, Start session is Play, which starts the game too.
 * VoiceOver says what a tap does and which session it is. Without a clock there is only I'm done.
 */
export function SessionButtons({ game: { id, title }, small, memo }: Props) {
  const session = useSessionClock(id);
  const { pause, resume } = usePauseSession();
  const endSession = useEndSession();
  const start = useStartSession();
  const onPc = usePcGame(id);
  const [failed, setFailed] = useState<'save' | 'play' | null>(null);
  // With large text they go under each other, so the words stay on one line. The microphone still fits.
  const large = useWindowDimensions().fontScale > 1.2;
  if (!session) return null;

  const attempt = (save: Promise<unknown>) => {
    buzz('tick');
    setFailed(null);
    save.catch(() => setFailed('save'));
  };
  const { state, clock } = session;
  /** The watch starts the session when the game is there, unless that is off. */
  const playOnPc = () => {
    if (!onPc) return;
    buzz('tick');
    setFailed(null);
    onPc.play().then(
      () => {
        if (!onPc.startsSession) attempt(state === 'paused' ? resume(id) : start(id));
      },
      () => setFailed('play'),
    );
  };
  const canPlay = Boolean(onPc?.file) && !onPc?.isOpen && (state === 'none' || state === 'paused');
  const usual = {
    none: {
      label: sessionWords.start,
      about: `${sessionWords.start}. Start a session of ${title}`,
      press: () => attempt(start(id)),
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
  const main =
    canPlay && usual
      ? {
          label: state === 'none' ? 'Play' : `Play  ${clock}`,
          about: `Play ${title}. Starts the game on this PC`,
          press: playOnPc,
        }
      : usual;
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
          {failed === 'play'
            ? "The game didn't start. Pick its program again in Details."
            : "That didn't save. Try again."}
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
