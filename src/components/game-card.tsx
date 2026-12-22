import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import { describeStars, playStates, type Game } from '@/domain/game';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';
import { Cover } from './cover';

export const openGame = (id: string) => router.push({ pathname: '/game/[id]', params: { id } });

/** Tells two games with the same title apart, and says where each one stands. */
export function describeGame(game: Game): string {
  const facts = [
    game.platform,
    game.region,
    game.releaseYear,
    game.playState !== 'notStarted' && playStates[game.playState],
  ].filter(Boolean);
  return facts.length > 0 ? facts.join(' · ') : `Added ${describeDay(game.createdAt).toLowerCase()}`;
}

const menuActions = [{ name: 'menu', label: 'More actions' }];

type Props = {
  game: Game;
  compact: boolean;
  titleLines: number;
  /** Another game has the same title, so the platform goes first. */
  shared: boolean;
  onMenu: () => void;
};

export function GameCard({ game, compact, titleLines, shared, onMenu }: Props) {
  const title = compact && shared && game.platform ? `${game.platform} · ${game.title}` : game.title;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${game.title}, ${describeGame(game)}`}
      accessibilityHint="Opens this game"
      accessibilityActions={menuActions}
      onAccessibilityAction={onMenu}
      onPress={() => openGame(game.id)}
      onLongPress={onMenu}
      style={({ pressed }) => [{ gap: space.sm }, pressed && { opacity: 0.7 }]}>
      <Cover game={game} />
      <View>
        <AppText variant={compact ? 'small' : 'body'} tone="text" bold numberOfLines={titleLines}>
          {title}
        </AppText>
        {!compact && (
          <AppText variant="small" numberOfLines={1}>
            {describeGame(game)}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

/** One line of the list view, for finding a game by name. */
export function GameRow({ game, onMenu }: { game: Game; onMenu: () => void }) {
  const styles = useStyles(makeStyles);
  const about = [
    game.favorite && 'Favorite',
    describeGame(game),
    game.overall !== null && `${game.overall}%`,
    game.stars !== null && describeStars(game.stars),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <InsideWindow value={true}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${game.title}, ${about}`}
          accessibilityHint="Opens this game"
          onPress={() => openGame(game.id)}
          onLongPress={onMenu}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
          <AppText bold numberOfLines={2}>
            {game.title}
          </AppText>
          <AppText variant="small" numberOfLines={1}>
            {about}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${game.title}`}
          onPress={onMenu}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <AppText variant="control">...</AppText>
        </Pressable>
      </View>
    </InsideWindow>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flex: 1,
      flexDirection: 'row',
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
    open: {
      flex: 1,
      minHeight: 56,
      justifyContent: 'center',
      paddingVertical: space.sm,
      paddingLeft: space.md,
    },
    more: { width: 52, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.6 },
  });
