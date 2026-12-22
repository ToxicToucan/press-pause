import { router } from 'expo-router';
import { Pressable } from 'react-native';

import type { Game } from '@/domain/game';

import { Cover } from './cover';

export function GameCard({ game, large }: { game: Game; large?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={game.title}
      accessibilityHint="Opens this game"
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })}
      style={({ pressed }) => pressed && { opacity: 0.75 }}>
      <Cover game={game} size={large ? 'large' : 'card'} square={large} />
    </Pressable>
  );
}
