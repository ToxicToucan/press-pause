/** What a game is about, in its Details box, or a button that looks it up. */

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { useJournal } from '@/state/journal-context';
import { getDescription, hasLookup, type Description } from '@/state/lookup';
import { useDescription } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';

const answers: Record<Description | 'failed', string | null> = {
  saved: null,
  none: 'IGDB has no description for this game. You can write your own.',
  unsure: 'The lookup can’t tell which game this is. Tap Look it up on the next page and pick yours.',
  failed: "The lookup isn't working right now. You can still write your own.",
};

/**
 * What the game is about, in its box on the page. Without a description it offers to look one up. Nothing
 * is sent before the player taps.
 */
export function AboutGame({ game }: { game: Game }) {
  const journal = useJournal();
  const description = useDescription(game.id);
  const [looking, setLooking] = useState(false);
  const [answer, setAnswer] = useState<keyof typeof answers | null>(null);
  if (description === undefined) return null;
  if (description) return <AppText>{description}</AppText>;
  if (!hasLookup) return null;

  const look = async () => {
    setLooking(true);
    setAnswer(await getDescription(journal, game).catch(() => 'failed' as const));
    setLooking(false);
  };
  const words = answer && answers[answer];
  return (
    <View style={styles.none}>
      {words && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          {words}
        </AppText>
      )}
      <View style={styles.button}>
        {answer === 'unsure' || answer === 'none' ? (
          <Button
            label={answer === 'none' ? 'Write it' : 'Pick the game'}
            kind="quiet"
            small
            onPress={() => router.push({ pathname: '/game/[id]/edit', params: { id: game.id } })}
          />
        ) : (
          <Button
            label={looking ? 'Looking' : 'Look up a description'}
            kind="quiet"
            small
            disabled={looking}
            accessibilityHint="Sends the title to find what the game is about"
            onPress={look}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  none: { gap: space.xs },
  button: { alignSelf: 'flex-start' },
});
