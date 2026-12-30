/** The way into the tour, on the sample game's page. */

import { use, useRef } from 'react';
import { View } from 'react-native';

import { useJournal } from '@/state/journal-context';
import { useSampleGame } from '@/state/records';
import { renewSampleGame } from '@/storage/sample';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { openGame } from '@/components/library/game-card';
import { useStartTour } from './tour';
import { TourContext } from './tour-spot';
import { useUndo } from '@/components/ui/undo';

/** On the made-up game's own page: the way into the tour. Other games show nothing. */
export function SampleRow({ gameId }: { gameId: string }) {
  const sample = useSampleGame();
  const startTour = useStartTour();
  const { tour } = use(TourContext);
  // The tour's own window has the same name, and offering it again meanwhile only confuses.
  if (sample?.id !== gameId || tour) return null;
  return (
    <View style={{ gap: space.sm }}>
      <Button
        label="Show me around"
        kind="quiet"
        small
        accessibilityHint="A short tour of this made-up game. You can stop it at any step."
        onPress={() => void startTour('game')}
      />
      <NewSample />
    </View>
  );
}

/** Offers the newest sample game to someone with an older one. */
export function NewSample() {
  const sample = useSampleGame();
  const journal = useJournal();
  const offer = useUndo();
  // Two fast taps must not make two games.
  const busy = useRef(false);
  if (!sample?.isOld) return null;
  const renew = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      openGame(await renewSampleGame(journal, sample));
    } catch {
      offer("That didn't save", renew, 'Try again');
    } finally {
      busy.current = false;
    }
  };
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small">
        There is a newer sample game with a character board, a map and more. This one stays, with anything you
        wrote in it, until you delete it.
      </AppText>
      <Button label="Add the new sample game" kind="quiet" small onPress={() => void renew()} />
    </View>
  );
}
