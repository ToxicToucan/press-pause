/** The games of one year. */

import { Pressable, StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { describeStars, starsOf } from '@/domain/games/score';
import { describePlayTime, describeShortTime } from '@/domain/sessions/session';
import { describeGameYear, type GameYear } from '@/domain/games/year';
import { space, useTheme } from '@/theme';
import { maxReadingWidth, useLayout } from '@/theme/layout';

import { AppText } from '@/components/ui/app-text';
import { Cover } from '@/components/pictures/cover';
import { holdMs } from '@/components/touch/motion';
import { menuActions, openGame } from './game-card';
import { SlidingText } from '@/components/ui/sliding-text';
import { CoverRating, SmallStars, useSayRating } from './stars';
import { StatusTag } from './status-tag';

/** A cover with its stars, a check in the month it was beaten, and the time when there is any. */
function PlayedCover({
  game,
  width,
  isBeaten,
  minutes = 0,
  onMenu,
}: {
  game: Game;
  width: number;
  isBeaten?: boolean;
  minutes?: number;
  onMenu?: () => void;
}) {
  const { caption } = useTheme();
  const say = useSayRating();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        game.title,
        isBeaten && 'beaten',
        game.rating && say(game.rating),
        minutes > 0 && describePlayTime(minutes),
      ]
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
      <SlidingText textStyle={caption} lines={2}>
        {game.title}
      </SlidingText>
      {minutes > 0 && (
        <AppText variant="small" numberOfLines={1}>
          {describeShortTime(minutes)}
        </AppText>
      )}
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
  games: { game: Game; isBeaten?: boolean; minutes?: number }[];
  onMenu?: (game: Game) => void;
}) {
  const inside = Math.min(useLayout().contentWidth, readingWidth) - windowSides;
  const across = Math.max(3, Math.floor((inside + gap) / (110 + gap)));
  const width = Math.floor((inside - gap * (across - 1)) / across);
  return (
    <View style={styles.covers}>
      {games.map(({ game, isBeaten, minutes }) => (
        <PlayedCover
          key={game.id}
          game={game}
          width={width}
          isBeaten={isBeaten}
          minutes={minutes}
          onMenu={onMenu && (() => onMenu(game))}
        />
      ))}
    </View>
  );
}

/** One game of a year on a line, with what can be changed about it behind the dots. */
export function YearRow({
  played,
  year,
  minutes,
  onMenu,
}: {
  played: GameYear;
  year: number;
  /** 0 when no time was written down. Then nothing is said about it. */
  minutes: number;
  onMenu: () => void;
}) {
  const { game } = played;
  const about = [
    describeGameYear(played, year),
    game.rating && describeStars(game.rating),
    minutes > 0 && describePlayTime(minutes),
  ]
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
          {(game.rating || minutes > 0) && (
            <View style={styles.line}>
              {game.rating && <SmallStars value={starsOf(game.rating)} />}
              {minutes > 0 && <AppText variant="small">{describePlayTime(minutes)}</AppText>}
            </View>
          )}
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
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md },
  more: { width: 44, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pressed: { opacity: 0.6 },
});
