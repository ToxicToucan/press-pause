/** Gives a game's pages the colors of its cover. */

import { useNavigation } from 'expo-router';
import { useEffect, useMemo, type PropsWithChildren } from 'react';

import { pageColors, type Game, type PageColors } from '@/domain/games/game';
import { photoIdOf } from '@/domain/pictures/picture';
import { useJournal } from '@/state/journal-context';
import { usePageColors } from '@/state/preferences';
import { useGame } from '@/state/records';
import { useReadCover } from '@/state/page-colors';
import { ThemeContext, useTheme, type Theme } from '@/theme';
import { coverPalette, readCover, toCoverColors, type CoverColors } from '@/theme/cover-colors';

import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';
import { coverArt, coverFor } from '@/components/pictures/cover-art';
import { useUndo } from '@/components/ui/undo';

const drawn = new Map<string, CoverColors>();

/** A built-in picture has four colors, and counts each by how much of it there is. */
function drawnColors(game: Game, { name, covers }: Theme): CoverColors {
  const { scene, palette } = coverFor(game);
  const key = [scene, palette, name].join();
  let colors = drawn.get(key);
  if (!colors) {
    const { totals } = coverArt(scene);
    const all = totals.reduce((sum, total) => sum + total, 0);
    const pixels = covers[palette].flatMap((hex, shade) => {
      const pixel = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
      return Array.from({ length: Math.round((totals[shade] / all) * 1000) }, () => [...pixel, 255]).flat();
    });
    colors = readCover(pixels);
    drawn.set(key, colors);
  }
  return colors;
}

type Props = PropsWithChildren<{
  gameId: string;
  /** The game's own page picks the color of the clock itself, because of its banner. */
  setsClock?: boolean;
}>;

/** Draws what is inside in the colors of the game's cover, when the player wants that. */
export function InPageColors({ gameId, setsClock = true, children }: Props) {
  const theme = useTheme();
  const game = useGame(gameId);
  const shared = usePageColors();
  const matches = (game?.pageColors ?? shared) === 'cover';
  useReadCover(game, matches);
  const colors =
    !game || !matches
      ? null
      : photoIdOf(game.cover)
        ? toCoverColors(game.coverColors)
        : drawnColors(game, theme);
  // The colors are read again after every save, so they are compared by what they say.
  const key = colors && JSON.stringify(colors);
  const shown = useMemo(() => {
    const read = toCoverColors(key);
    return read ? { ...theme, ...coverPalette(theme, read) } : theme;
  }, [theme, key]);
  const { statusBar } = shown;
  const navigation = useNavigation();
  useEffect(() => {
    if (setsClock) navigation.setOptions({ statusBarStyle: statusBar });
  }, [setsClock, navigation, statusBar]);
  return <ThemeContext value={shown}>{children}</ThemeContext>;
}

/** For one game. It wins over the setting for every game. */
export function PageColorChoices({
  game: { id, pageColors: own },
  onPick,
}: {
  game: Game;
  onPick?: () => void;
}) {
  const { games } = useJournal();
  const shared = usePageColors();
  const offer = useUndo();
  const pick = (next: PageColors) => {
    onPick?.();
    if (next === (own ?? shared)) return;
    // Back to what every game has, so it follows that again.
    const saved = next === shared ? null : next;
    games.setPageColors(id, saved).then(
      () => offer(`${pageColors[next]}, on this game`, () => games.setPageColors(id, own)),
      () => offer("That didn't save", () => games.setPageColors(id, saved), 'Try again'),
    );
  };
  return (
    <>
      <AppText variant="small">Colors, on this game</AppText>
      <Chips accessibilityRole="radiogroup">
        {(Object.keys(pageColors) as PageColors[]).map((name) => (
          <Chip
            key={name}
            role="radio"
            label={pageColors[name]}
            selected={name === (own ?? shared)}
            onPress={() => pick(name)}
          />
        ))}
      </Chips>
    </>
  );
}
