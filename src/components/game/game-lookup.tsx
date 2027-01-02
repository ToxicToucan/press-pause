/** Look it up: finds a game's details on the internet. */

import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { describeFound, describeOtherTitle, type FoundGame } from '@/domain/games/lookup';
import { findGames } from '@/state/lookup';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';

type Props = { words: string; onPick: (game: FoundGame) => void };

const shownAtFirst = 5;

/** Finds the game on the internet, only when asked. Typing by hand always works too. */
export function GameLookup({ words, onPick }: Props) {
  const styles = useStyles(makeStyles);
  const [looking, setLooking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [answer, setAnswer] = useState<{ words: string; games: FoundGame[] }>();
  const [showAll, setShowAll] = useState(false);

  // The title is only sent when the player taps the button, never while typing.
  async function look() {
    setLooking(true);
    setFailed(false);
    setAnswer(undefined);
    setShowAll(false);
    try {
      setAnswer({ words, games: await findGames(words) });
    } catch {
      setFailed(true);
    } finally {
      setLooking(false);
    }
  }

  // The first few are enough most of the time.
  const found = answer?.games ?? [];
  const shown = showAll ? found : found.slice(0, shownAtFirst);
  return (
    <View style={styles.lookup}>
      <Button
        label={looking ? 'Looking' : 'Look it up'}
        kind="quiet"
        accessibilityHint="Sends the title to find the cover and details"
        disabled={looking}
        why={!words && 'Type the title first.'}
        onPress={look}
      />
      {failed && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          The lookup isn&apos;t working right now. You can still type everything yourself.
        </AppText>
      )}
      {answer && found.length === 0 && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          Nothing found for {answer.words}. You can still save it.
        </AppText>
      )}
      {shown.map((game) => (
        <Pressable
          key={game.id}
          accessibilityRole="button"
          accessibilityLabel={[game.title, describeOtherTitle(game), describeFound(game)]
            .filter(Boolean)
            .join(', ')}
          accessibilityHint="Fills in the details"
          onPress={() => {
            setAnswer(undefined);
            onPick(game);
          }}
          style={({ pressed }) => [styles.game, pressed && { opacity: 0.6 }]}>
          <View style={styles.cover}>
            {game.cover && (
              <Image accessible={false} source={{ uri: game.cover.small }} style={StyleSheet.absoluteFill} />
            )}
          </View>
          <View style={styles.words}>
            <AppText bold>{game.title}</AppText>
            {game.alsoCalled && <AppText variant="small">{describeOtherTitle(game)}</AppText>}
            <AppText variant="small" numberOfLines={2}>
              {describeFound(game)}
            </AppText>
            {game.description && (
              <AppText variant="small" tone="text" numberOfLines={2}>
                {game.description.replace(/\s+/g, ' ')}
              </AppText>
            )}
          </View>
        </Pressable>
      ))}
      {found.length > shown.length && (
        <Button label={`Show all ${found.length}`} kind="quiet" onPress={() => setShowAll(true)} />
      )}
      {found.length > 0 && <AppText variant="small">Game data from IGDB.com</AppText>}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    lookup: { gap: space.sm },
    game: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    cover: {
      width: 48,
      height: 64,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surfaceRaised,
    },
    words: { flex: 1 },
  });
