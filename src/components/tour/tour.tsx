/** The card with the words of the tour. */

import { router, usePathname } from 'expo-router';
import { use, useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeStep, nextStep, stepAfterSession, tourWords, type TourStep } from '@/domain/app/tour';
import { useJournal } from '@/state/journal-context';
import { useSampleGame } from '@/state/records';
import { addSampleGame } from '@/storage/sample';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { buttonRow } from '@/components/session/session-button';
import { useSessionClock } from '@/components/session/timer';
import { useUndo } from '@/components/ui/undo';

import { TourContext, type Tour } from './tour-spot';

/** Starts on the made-up game: from the Library, or from the game's own page when that is where the player is. */
export function useStartTour() {
  const { setTour } = use(TourContext);
  const sample = useSampleGame();
  const journal = useJournal();
  const offer = useUndo();
  // Two fast taps must not make two games.
  const busy = useRef(false);
  const start = async (from: 'library' | 'game' = 'library') => {
    if (busy.current) return;
    if (from === 'game' && sample) {
      setTour({ step: 'write', first: 'write', gameId: sample.id, added: false });
      return;
    }
    busy.current = true;
    // First, so nobody watches the game being put together on the page behind.
    router.navigate('/');
    try {
      const gameId = sample?.id ?? (await addSampleGame(journal));
      setTour({ step: 'library', first: 'library', gameId, added: !sample });
    } catch {
      offer("That didn't save", () => start(from), 'Try again');
    } finally {
      busy.current = false;
    }
  };
  return start;
}

const tabPages = ['/', '/inbox', '/player', '/more'];

/**
 * The tour's window. It shows on the main pages and waits while another one is open. It moves to the
 * top where it would cover the box to hold.
 */
export function TourCard({ at }: { at: 'top' | 'bottom' }) {
  const { tour } = use(TourContext);
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (!tour) return null;
  const isGame = /^\/game\/[^/]+$/.test(path);
  if (!isGame && !tabPages.includes(path)) return null;
  const isHigh = isGame && (tour.step === 'hold' || tour.step === 'end');
  if (isHigh !== (at === 'top')) return null;
  const card = <Card tour={tour} path={path} />;
  if (at === 'bottom') return card;
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.high,
        {
          top: insets.top + space.sm,
          paddingLeft: insets.left + space.md,
          paddingRight: insets.right + space.md,
        },
      ]}>
      {card}
    </View>
  );
}

/**
 * The card of the tour: what to try now, and the way on. Some steps go on by themselves once the player did
 * what they say.
 */
function Card({ tour, path }: { tour: Tour; path: string }) {
  const { setTour } = use(TourContext);
  const { games } = useJournal();
  const offerUndo = useUndo();
  const session = useSessionClock(tour.gameId);
  const { step, first, gameId, added } = tour;
  const page = `/game/${gameId}`;

  const go = useCallback((next: TourStep) => setTour({ ...tour, step: next }), [setTour, tour]);

  // A session without a clock has nothing to pause, so the tour goes straight to I'm done.
  const state =
    session &&
    (session.state === 'untimed'
      ? 'paused'
      : session.state === 'none' || session.state === 'paused'
        ? session.state
        : 'on');
  useEffect(() => {
    const next = state && stepAfterSession(step, state);
    if (next && next !== step) go(next);
  }, [state, step, go]);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(tourWords[step]);
  }, [step]);

  const next = () => {
    go(nextStep(step));
    if (path !== page) router.navigate({ pathname: '/game/[id]', params: { id: gameId } });
  };
  const close = () => setTour(null);
  const takeAway = () => {
    games.remove(gameId).then(
      () => {
        close();
        offerUndo('Deleted the made-up game', () => games.restore(gameId));
        if (path === page) router.dismissTo('/');
      },
      () => offerUndo("That didn't save", () => games.remove(gameId), 'Try again'),
    );
  };

  const isEnd = step === 'end';
  const button = (label: string, onPress: () => void) => (
    <View key={label} style={styles.button}>
      <Button label={label} kind="quiet" small onPress={onPress} />
    </View>
  );
  return (
    <View style={styles.card}>
      <Panel main label="Show me around" note={describeStep(step, first)}>
        <AppText>{tourWords[step]}</AppText>
        <View style={buttonRow}>
          {isEnd
            ? [button('Keep it', close), button('Delete it', takeAway)]
            : [
                button('Stop', added ? takeAway : close),
                button(step === 'play' ? 'Skip this part' : 'Next', next),
              ]}
        </View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 440 },
  high: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  button: { flexGrow: 1 },
});
