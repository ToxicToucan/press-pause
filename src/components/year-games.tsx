import { Pressable, StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { describeStars, starsOf } from '@/domain/score';
import { describeGameYear, type GameYear } from '@/domain/year';
import { space, useTheme } from '@/theme';
import { maxReadingWidth, useLayout } from '@/theme/layout';

import { AppText } from './app-text';
import { Cover } from './cover';
import { holdMs } from './feel';
import { menuActions, openGame } from './game-card';
import { CoverRating, SmallStars, useSayRating } from './stars';
import { StatusTag } from './status-tag';

/** A cover with its stars, and a check in the month it was beaten. */
function PlayedCover({
  game,
  width,
  isBeaten,
  onMenu,
}: {
  game: Game;
  width: number;
  isBeaten?: boolean;
  onMenu?: () => void;
}) {
  const { caption } = useTheme();
  const say = useSayRating();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[game.title, isBeaten && 'beaten', game.rating && say(game.rating)]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Opens this game"
      {...(onMenu && { accessibilityActions: menuActions, onAccessibilityAction: onMenu })}
      onPress={() => openGame(game.id)}
      onLongPress={onMenu}
      delayLongPress={holdMs}
      style={({ pressed }) => [{ width, gap: 6 }, pressed && styles.pressed]}>
      <View>
        <Cover game={game} />
        {isBeaten && (
          <View style={styles.tag}>
            <StatusTag state="beaten" />
          </View>
        )}
        {game.rating && <CoverRating rating={game.rating} />}
      </View>
      <AppText style={caption} numberOfLines={2}>
        {game.title}
      </AppText>
    </Pressable>
  );
}

/** Pages don't get wider than this. */
const readingWidth = maxReadingWidth - space.lg * 2;
const gap = 14;
/** The edge and the room inside a window, on both sides, and its shadow. */
const windowSides = 34;

/** Covers in rows, three or more next to each other. They fit inside a window as wide as the page. */
export function PlayedCovers({
  games,
  onMenu,
}: {
  games: { game: Game; isBeaten?: boolean }[];
  onMenu?: (game: Game) => void;
}) {
  const inside = Math.min(useLayout().contentWidth, readingWidth) - windowSides;
  const across = Math.max(3, Math.floor((inside + gap) / (110 + gap)));
  const width = Math.floor((inside - gap * (across - 1)) / across);
  return (
    <View style={styles.covers}>
      {games.map(({ game, isBeaten }) => (
        <PlayedCover
          key={game.id}
          game={game}
          width={width}
          isBeaten={isBeaten}
          onMenu={onMenu && (() => onMenu(game))}
        />
      ))}
    </View>
  );
}

/** One game of a year on a line, with what can be changed about it behind the dots. */
export function YearRow({ played, year, onMenu }: { played: GameYear; year: number; onMenu: () => void }) {
  const { game } = played;
  const about = [describeGameYear(played, year), game.rating && describeStars(game.rating)]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${game.title}, ${about}`}
        accessibilityHint="Opens this game"
        accessibilityActions={menuActions}
        onAccessibilityAction={onMenu}
        onPress={() => openGame(game.id)}
        onLongPress={onMenu}
        delayLongPress={holdMs}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
        <View style={styles.small}>
          <Cover game={game} />
        </View>
        <View style={styles.words}>
          <AppText numberOfLines={2}>{game.title}</AppText>
          <AppText variant="small" numberOfLines={2}>
            {describeGameYear(played, year)}
          </AppText>
          {game.rating && <SmallStars value={starsOf(game.rating)} />}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More actions for ${game.title}`}
        onPress={onMenu}
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
        <AppText variant="control">...</AppText>
      </Pressable>
    </View>
  );
}

/** A small name above what it is, with the cover it is about. */
export function YearFact({ label, value, game }: { label: string; value: string; game?: Game }) {
  return (
    <View accessible style={styles.fact}>
      {game && (
        <View style={styles.small}>
          <Cover game={game} />
        </View>
      )}
      <View style={styles.words}>
        <AppText variant="small">{label}</AppText>
        <AppText>{value}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  covers: { flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: gap },
  tag: { position: 'absolute', left: 0, top: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  open: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  small: { width: 40 },
  words: { flex: 1 },
  more: { width: 44, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pressed: { opacity: 0.6 },
});
