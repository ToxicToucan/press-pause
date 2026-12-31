/** The library beside a game, on a wide screen. */

import { useMemo, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { stateOf } from '@/domain/games/kinds';
import { filterGames, sortGames } from '@/domain/games/library';
import { useJournal } from '@/state/journal-context';
import { useLibraryOrder, useLibrarySort } from '@/state/preferences';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useScreenInsets, type Beside } from '@/theme/layout';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { HoldToOpen } from '@/components/touch/motion';
import { SlidingText } from '@/components/ui/sliding-text';

import { useGameMenu } from './game-menu';
import { StatusTag } from './status-tag';

const row = 64;

type Props = { games: Game[]; open: string; beside: Beside; onOpen: (id: string) => void };

/** The library next to the open game, where there is room for both. */
export function LibraryColumn({ games, open, beside: { side, width }, onOpen }: Props) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const { settings } = useJournal();
  const sort = useLibrarySort();
  const order = useLibraryOrder();
  const menu = useGameMenu();
  const { fontScale } = useWindowDimensions();
  // Every row has the same height, so the list can jump to the open game without drawing those above it.
  const height = Math.round(row * Math.max(1, fontScale));
  const shown = useMemo(
    () => (sort && order ? sortGames(filterGames(games, 'all'), sort, order) : []),
    [games, sort, order],
  );
  // Only where it starts. Tapping a game here must not move the list under the finger.
  const list = useRef<FlatList<Game>>(null);
  const hasStarted = useRef(false);
  const showOpenGame = () => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    const above = shown.findIndex(({ id }) => id === open) - 1;
    if (above > 0) list.current?.scrollToOffset({ offset: above * height, animated: false });
  };
  return (
    <View
      style={[
        styles.column,
        side === 'left' ? styles.onLeft : styles.onRight,
        {
          width,
          paddingTop: insets.top + space.md,
          [side === 'left' ? 'paddingLeft' : 'paddingRight']: insets[side],
        },
      ]}>
      <View style={styles.header}>
        <InsideWindow value={true}>
          <AppText variant="control" accessibilityRole="header">
            Games
          </AppText>
        </InsideWindow>
        <Button
          label="Hide"
          accessibilityLabel="Hide the list of games"
          kind="quiet"
          small
          onPress={() => void settings.set('gameList', 'off')}
        />
      </View>
      {menu.failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {sort && order && (
        <InsideWindow value={true}>
          <FlatList
            ref={list}
            data={shown}
            extraData={open}
            keyExtractor={({ id }) => id}
            onContentSizeChange={showOpenGame}
            getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
            contentContainerStyle={{ paddingBottom: insets.bottom + space.md }}
            renderItem={({ item: game }) => {
              const selected = game.id === open;
              return (
                <HoldToOpen onHold={() => menu.open(game)}>
                  {(hold) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${game.title}, ${stateOf(game)}`}
                      accessibilityState={{ selected }}
                      aria-selected={selected}
                      accessibilityActions={[{ name: 'menu', label: 'More actions' }]}
                      onAccessibilityAction={() => menu.open(game)}
                      onPress={() => !selected && onOpen(game.id)}
                      onLongPress={hold}
                      style={({ pressed }) => [
                        styles.game,
                        { height },
                        selected && styles.selected,
                        pressed && styles.pressed,
                      ]}>
                      <StatusTag state={game.playState} size={26} />
                      <SlidingText
                        lines={2}
                        touched={selected}
                        tone={selected ? 'onSelected' : 'text'}
                        style={styles.title}>
                        {game.title}
                      </SlidingText>
                    </Pressable>
                  )}
                </HoldToOpen>
              );
            }}
          />
        </InsideWindow>
      )}
      {menu.menu}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    column: { borderColor: colors.line, backgroundColor: colors.surface },
    onLeft: { borderRightWidth: borderWidth },
    onRight: { borderLeftWidth: borderWidth },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.md,
      paddingBottom: space.sm,
    },
    game: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
      borderTopWidth: borderWidth,
      borderColor: colors.panelLine,
    },
    selected: { backgroundColor: colors.selected },
    pressed: { opacity: 0.6 },
    title: { flex: 1 },
  });
