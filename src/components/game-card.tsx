import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import { playStates, type Game } from '@/domain/game';
import { space } from '@/theme';

import { AppText } from './app-text';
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

type Props = {
  game: Game;
  compact: boolean;
  titleLines: number;
  /** Another game has the same title, so the platform goes first. */
  shared: boolean;
};

export function GameCard({ game, compact, titleLines, shared }: Props) {
  const title = compact && shared && game.platform ? `${game.platform} · ${game.title}` : game.title;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${game.title}, ${describeGame(game)}`}
      accessibilityHint="Opens this game"
      onPress={() => openGame(game.id)}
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
