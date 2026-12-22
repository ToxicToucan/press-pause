import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import type { Game } from '@/domain/game';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Cover } from './cover';

export const openGame = (id: string) => router.push({ pathname: '/game/[id]', params: { id } });

export function GameCard({
  game,
  compact,
  titleLines,
}: {
  game: Game;
  compact: boolean;
  titleLines: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={game.title}
      accessibilityHint="Opens this game"
      onPress={() => openGame(game.id)}
      style={({ pressed }) => [{ gap: space.sm }, pressed && { opacity: 0.7 }]}>
      <Cover gameId={game.id} />
      <View>
        <AppText variant={compact ? 'small' : 'body'} tone="text" bold numberOfLines={titleLines}>
          {game.title}
        </AppText>
        {!compact && (
          <AppText variant="small" numberOfLines={1}>
            Added {describeDay(game.createdAt).toLowerCase()}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}
