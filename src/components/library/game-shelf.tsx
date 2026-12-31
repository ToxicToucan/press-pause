/** The older, simple shelf, which slides sideways. */

import { useRef, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { GameCard } from './game-card';
import { GameSpot, useShelfScroll } from '@/components/library/drag/drag-area';
import type { ShelfId } from '@/components/library/drag/game-dragger';
import { useSteadyScroll } from '@/components/page/scroll-position';
import { MinimizeButton } from '@/components/page/window-buttons';

/** Scroll views cut off shadows, so each shelf has room around it for the glow. */
export const glowRoom = 20;
const gap = 24;

/** Any bigger and the name, the count and the button run into each other on a narrow screen. */
const largest = 1.4;

type HeadingProps = {
  /** Drawn before the name. */
  mark: ReactNode;
  name: string;
  count: number;
  /** What is counted, for VoiceOver. */
  things?: [one: string, many: string];
  /** Something to do with the whole shelf, while it is open. */
  action?: { label: string; about: string; onPress: () => void };
  isClosed?: boolean;
  /** Left out where there is nothing to open. */
  onToggle?: () => void;
};

/** The line over a shelf, which opens and shuts it. */
export function ShelfHeading({
  mark,
  name,
  count,
  things = ['game', 'games'],
  action,
  isClosed = false,
  onToggle,
}: HeadingProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.heading}>
      {/* The button on the right does the same for VoiceOver. */}
      <Pressable accessible={false} onPress={onToggle} style={styles.name}>
        <View style={styles.mark}>{mark}</View>
        <AppText
          variant="label"
          maxFontSizeMultiplier={largest}
          accessibilityLabel={`${name}, ${count} ${things[count === 1 ? 0 : 1]}`}>
          {name}
        </AppText>
        <AppText variant="small" maxFontSizeMultiplier={largest} accessible={false}>
          {count}
        </AppText>
        <View style={styles.line} />
      </Pressable>
      {action && !isClosed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.about}
          onPress={action.onPress}
          hitSlop={8}
          style={({ pressed }) => [styles.all, pressed && { opacity: 0.6 }]}>
          <AppText variant="control" tone="link" maxFontSizeMultiplier={largest} style={styles.allText}>
            {action.label}
          </AppText>
        </Pressable>
      )}
      {onToggle && (
        <View style={styles.button}>
          <MinimizeButton
            glyph={isClosed ? 'open' : 'minimize'}
            label={isClosed ? `Open ${name}` : `Minimize ${name}`}
            ink={colors.onBackground}
            fill={colors.background}
            onPress={onToggle}
          />
        </View>
      )}
    </View>
  );
}

export const fitsOnShelf = (count: number, coverWidth: number, width: number) =>
  count * (coverWidth + gap) - gap <= width;

type Props = {
  id: ShelfId;
  games: Game[];
  coverWidth: number;
  /** From the edge of the screen to the first and last cover. */
  sides: { paddingLeft: number; paddingRight: number };
  isShared: (game: Game) => boolean;
  onMenu: (game: Game) => void;
};

/** Covers side by side. The next one peeks in when there are more. */
export function GameShelf({ id: shelf, games, coverWidth, sides, isShared, onMenu }: Props) {
  const list = useRef<FlatList<Game>>(null);
  const scrolled = useSteadyScroll('x');
  const isHolding = useShelfScroll(shelf, (distance) =>
    list.current?.scrollToOffset({ offset: scrolled.by(distance), animated: false }),
  );
  return (
    <FlatList
      ref={list}
      horizontal
      scrollEnabled={!isHolding}
      scrollEventThrottle={32}
      onScroll={({ nativeEvent }) => {
        scrolled.seen(nativeEvent);
      }}
      // Tapping the clock scrolls the page, not this.
      scrollsToTop={false}
      data={games}
      keyExtractor={({ id }) => id}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={6}
      contentContainerStyle={[{ gap, paddingVertical: glowRoom }, sides]}
      renderItem={({ item: game }) => (
        <GameSpot game={game} shelf={shelf} among={games} style={{ width: coverWidth }}>
          {(hold, moves) => (
            <GameCard
              game={game}
              titleLines={2}
              shared={isShared(game)}
              onShelf
              onMenu={() => onMenu(game)}
              onHold={hold}
              moves={moves}
            />
          )}
        </GameSpot>
      )}
    />
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    heading: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
    },
    name: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
    },
    // As wide as a play state, so the names line up.
    mark: { minWidth: 26, alignItems: 'center' },
    // Lines up with the last cover. The rest of the room to tap is past it.
    button: { marginHorizontal: -11 },
    line: { flex: 1, height: borderWidth, backgroundColor: colors.panelLine },
    all: { minHeight: 40, justifyContent: 'center' },
    allText: { fontSize: 15 },
  });
