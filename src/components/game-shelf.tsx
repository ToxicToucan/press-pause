import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { playStates, type Game, type PlayState } from '@/domain/game';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { GameCard } from './game-card';
import { StatusTag } from './status-tag';

/** Scroll views cut off shadows, so each shelf has room around it for the glow. */
export const glowRoom = 20;
const gap = 24;

type HeadingProps = {
  state: PlayState;
  count: number;
  /** Left out when every game is already in view. */
  onSeeAll?: () => void;
};

export function ShelfHeading({ state, count, onSeeAll }: HeadingProps) {
  const styles = useStyles(makeStyles);
  const name = playStates[state];
  return (
    <View style={styles.heading}>
      <StatusTag state={state} />
      <AppText variant="label" accessibilityLabel={`${name}, ${count === 1 ? '1 game' : `${count} games`}`}>
        {name}
      </AppText>
      <AppText variant="small" accessible={false}>
        {count}
      </AppText>
      <View style={styles.line} />
      {onSeeAll && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`See all in ${name}`}
          onPress={onSeeAll}
          hitSlop={8}
          style={({ pressed }) => [styles.all, pressed && { opacity: 0.6 }]}>
          <AppText variant="control" tone="link" style={styles.allText}>
            See all
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

export const fitsOnShelf = (count: number, coverWidth: number, width: number) =>
  count * (coverWidth + gap) - gap <= width;

type Props = {
  games: Game[];
  coverWidth: number;
  /** From the edge of the screen to the first and last cover. */
  sides: { paddingLeft: number; paddingRight: number };
  isShared: (game: Game) => boolean;
  onMenu: (game: Game) => void;
};

/** Covers side by side. The next one peeks in when there are more. */
export function GameShelf({ games, coverWidth, sides, isShared, onMenu }: Props) {
  return (
    <FlatList
      horizontal
      data={games}
      keyExtractor={({ id }) => id}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={6}
      contentContainerStyle={[{ gap, paddingVertical: glowRoom }, sides]}
      renderItem={({ item: game }) => (
        <View style={{ width: coverWidth }}>
          <GameCard
            game={game}
            compact
            titleLines={2}
            shared={isShared(game)}
            onShelf
            onMenu={() => onMenu(game)}
          />
        </View>
      )}
    />
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    heading: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: space.sm },
    line: { flex: 1, height: borderWidth, backgroundColor: colors.panelLine },
    all: { minHeight: 40, justifyContent: 'center' },
    allText: { fontSize: 15 },
  });
