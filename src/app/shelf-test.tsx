import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Box } from '@/components/bookcase/box';
import { GameCard } from '@/components/game-card';
import { boxPoses, boxSize, roomOf, toSlots, type BoxPose } from '@/domain/bookcase';
import { genres, playStates, type Game, type Genre, type PlayState } from '@/domain/game';
import { useTheme } from '@/theme';

/** Only for measuring, never in a build. */
const size = boxSize(90);
const states = Object.keys(playStates) as PlayState[];
const words = ['Lantern', 'Copper', 'Night', 'Glass', 'Iron', 'Hollow', 'Paper', 'Brass', 'Salt', 'Cloud'];
const systems = ['PlayStation 2', 'Nintendo Switch', 'PC', 'Super Nintendo', 'PlayStation 5'];
const made = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `made-${i}`, title: `${words[i % 10]} ${words[(i * 7 + 3) % 10]} ${i}`, genre: (Object.keys(genres) as Genre[])[i % 14],
    platform: systems[i % 5], releaseYear: 1990 + (i % 35), playState: states[i % states.length], cover: null,
    rating: i % 3 ? { score: 40 + (i % 60), as: 'stars' } : null, region: null, createdAt: '2026-01-01',
  })) as unknown as Game[];
const none = { onMenu: () => {}, onHold: () => {}, moves: [] };

type Rolls = { scrollToOffset(to: { offset: number; animated: boolean }): void };

/** How long the frames take while a shelf moves, as the app's own code sees it. */
async function roll(list: Rolls) {
  const times: number[] = [];
  let last = performance.now();
  for (let step = 0; step < 150; step++) {
    list.scrollToOffset({ offset: step * 14, animated: false });
    await new Promise((next) => requestAnimationFrame(next));
    const now = performance.now();
    times.push(now - last);
    last = now;
  }
  times.sort((a, b) => a - b);
  return `mid ${times[75].toFixed(0)} worst5% ${times[142].toFixed(0)} max ${times[149].toFixed(0)}`;
}

function Shelf({ games, look, list }: { games: Game[]; look: string; list?: (it: Rolls | null) => void }) {
  const { colors } = useTheme();
  const slots = useMemo(
    () => toSlots(games, (game) => (look === 'mixed' ? boxPoses[Number(game.id.slice(5)) % 4 % 3] : look === 'today' ? 'cover' : (look as BoxPose)), size),
    [games, look],
  );
  if (look === 'today') {
    return (
      <FlatList ref={list} horizontal data={games} keyExtractor={({ id }) => id} initialNumToRender={6} contentContainerStyle={{ gap: 24, padding: 20 }}
        renderItem={({ item }) => <View style={{ width: 92 }}><GameCard game={item} titleLines={2} shared={false} onShelf {...none} /></View>} />
    );
  }
  return (
    <View style={{ height: 210 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 40, backgroundColor: '#a8713d', borderTopWidth: 14, borderBottomWidth: 2, borderTopColor: '#d3a468' }} />
      <FlatList ref={list} horizontal data={slots} keyExtractor={({ key }) => key} initialNumToRender={look === 'spine' ? 11 : 5} windowSize={5}
        getItemLayout={(_, index) => ({ index, offset: 20 + (slots[index]?.at ?? 0), length: slots[index]?.wide ?? 0 })}
        contentContainerStyle={{ paddingHorizontal: 20 }}
        renderItem={({ item: { items, pose, wide } }) => (
          <View style={{ width: wide, height: 210 }}>
            {items.map((game, level) => (
              <View key={game.id} style={{ position: 'absolute', left: wide / 2 - 8, bottom: 32 + level * size.depth + roomOf(size, pose).tall / 2 }}>
                <Box game={game} size={size} pose={pose} />
              </View>
            ))}
            {pose === 'cover' && (
              <View style={{ position: 'absolute', left: 0, right: 2, bottom: 3, height: 20, paddingHorizontal: 4, backgroundColor: colors.surface }}>
                <AppText variant="small" numberOfLines={1}>{items[0].title}</AppText>
              </View>
            )}
          </View>
        )} />
    </View>
  );
}

export default function ShelfTest() {
  const { n = '100', look = 'mixed' } = useLocalSearchParams<{ n?: string; look?: string }>();
  const games = useMemo(() => made(Number(n)), [n]);
  const first = useRef<Rolls | null>(null);
  const [opened] = useState(() => performance.now());
  const [said, setSaid] = useState('Measuring');
  useEffect(() => {
    if (look === 'none') return;
    let gone = false;
    const wait = setTimeout(async () => {
      const result = first.current && (await roll(first.current));
      first.current?.scrollToOffset({ offset: 0, animated: false });
      if (!gone) setSaid(`Measured ${look} ${n}, open ${Math.round(ready.current)}, ${result}`);
    }, 2500);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [look, n]);
  const ready = useRef(0);
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      ready.current = performance.now() - opened;
    }));
  }, [opened]);
  return (
    <ScrollView testID="page" style={{ paddingTop: 20 }}>
      <AppText>{said}</AppText>
      {states.map((state, index) => (
        <Shelf key={state} look={look} list={index ? undefined : (it) => { first.current = it; }} games={games.filter(({ playState }) => playState === state)} />
      ))}
    </ScrollView>
  );
}
