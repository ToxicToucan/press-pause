/** Up next, in order. */

import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { ArrangeSlot, useArranging } from '@/components/touch/arrange';
import { BackLink } from '@/components/tabs/back-link';
import { HoldContext } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { describeGame, openGame } from '@/components/library/game-card';
import { findGameLabel, noGameFound } from '@/components/library/game-list';
import { useGameMenu } from '@/components/library/game-menu';
import { useKeptPlace } from '@/components/page/keep-scroll-place';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useBin } from '@/components/touch/trash-bin';
import { useUndo } from '@/components/ui/undo';
import { useShowMore } from '@/components/ui/use-show-more';
import { placeId } from '@/domain/basics/boxes';
import type { Game } from '@/domain/games/game';
import { filterGames, findGames, isLargeLibrary, moveBy, sortGames, upNext } from '@/domain/games/library';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useGames } from '@/state/records';
import { useToday } from '@/state/today';
import { space, useTheme } from '@/theme';

const shownAtFirst = 8;

/** The order to play things in. A game is moved by holding and dragging it, or with its buttons. */
export default function UpNextScreen() {
  const { games: journal } = useJournal();
  const games = useGames();
  const now = useToday();
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState('');
  const words = useDeferredValue(typed);
  const cut = useShowMore(shownAtFirst);
  const { colors } = useTheme();
  const attempt = (action: Promise<unknown>) => {
    setFailed(false);
    return action.catch(() => setFailed(true));
  };
  const menu = useGameMenu();
  const { scroller, place, remember } = useKeptPlace();
  const queue = upNext(games ?? []);
  const order = queue.map(({ id }) => id);
  const bin = useBin();
  // Holding a line lifts it, to put it elsewhere in the line or to take it out.
  const arranger = useArranging({
    scroller,
    place,
    what: 'lines',
    order: order.join(),
    onDrop: (id, spot) => {
      const next = placeId(order, id, spot);
      if (next.join() === order.join()) return false;
      const title = queue.find((game) => game.id === id)?.title ?? '';
      void attempt(
        journal.saveQueue(next).then(() => offerUndo(`Moved ${title}`, () => journal.saveQueue(order))),
      );
      return true;
    },
    bin,
    toBin: (id) => {
      const game = queue.find((one) => one.id === id);
      return game ? { label: 'Take out', onDrop: () => void remove(game) } : null;
    },
  });
  if (!games) return <Screen />;

  // Games that aren't in line yet, to add. What is typed searches these.
  const others = sortGames(
    filterGames(games, 'all').filter(({ id }) => !order.includes(id)),
    'priority',
  );
  const { shown, moreLabel, showMore } = cut(words.trim() ? findGames(others, words) : others);
  const remove = ({ id, title }: Game) =>
    attempt(
      journal
        .setQueued(id, false)
        .then(() => offerUndo(`Took ${title} out of Up next`, () => journal.saveQueue(order))),
    );

  const lift = (game: Game) => {
    buzz('hold');
    arranger.lift(game.id, () => menu.open(game));
  };

  return (
    <Screen
      scroller={scroller}
      locked={arranger.isLocked}
      bin={bin}
      onScroll={({ nativeEvent }) => remember(nativeEvent.contentOffset.y)}>
      <BackLink onPress={() => leavePage('/')} />
      <AppText variant="screenTitle">Up next</AppText>
      <Panel
        main
        list={queue.length}
        label="Play in this order"
        note={queue.length > 0 ? String(queue.length) : undefined}>
        {(failed || menu.failed) && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        {queue.length === 0 && (
          <AppText tone="textMuted">
            {others.length > 0
              ? 'Nothing lined up. Pick what you want to play after this.'
              : 'Nothing lined up. Add a game you want to play after this.'}
          </AppText>
        )}
        {games.length === 0 && (
          <Button label="Add a game" kind="quiet" onPress={() => router.push('/add-game')} />
        )}
        {queue.map((game, index) => (
          <ArrangeSlot key={game.id} id={game.id} arranger={arranger}>
            <HoldContext value={() => lift(game)}>
              <View style={[styles.row, arranger.heldId === game.id && { backgroundColor: colors.surface }]}>
                <AppText variant="control">{index + 1}</AppText>
                <View style={styles.name}>
                  <LinkRow label={game.title} onPress={() => openGame(game.id)} />
                </View>
                <Button
                  label="▲"
                  kind="quiet"
                  small
                  disabled={index === 0}
                  accessibilityLabel={`Move ${game.title} up`}
                  onPress={() => attempt(journal.saveQueue(moveBy(order, game.id, -1)))}
                />
                <Button
                  label="▼"
                  kind="quiet"
                  small
                  disabled={index === queue.length - 1}
                  accessibilityLabel={`Move ${game.title} down`}
                  onPress={() => attempt(journal.saveQueue(moveBy(order, game.id, 1)))}
                />
                <Button
                  label="×"
                  kind="quiet"
                  small
                  accessibilityLabel={`Take ${game.title} out`}
                  onPress={() => remove(game)}
                />
              </View>
            </HoldContext>
          </ArrangeSlot>
        ))}
      </Panel>
      {others.length > 0 && (
        <Panel list={shown.length} label="Add a game" note={String(others.length)}>
          {(isLargeLibrary(others) || typed !== '') && (
            <Field
              label={findGameLabel}
              finds
              hideLabel
              placeholder={findGameLabel}
              returnKeyType="search"
              value={typed}
              onChangeText={setTyped}
            />
          )}
          {shown.length === 0 && (
            <AppText variant="small" accessibilityLiveRegion="polite">
              {noGameFound}
            </AppText>
          )}
          {shown.map((game) => (
            <View key={game.id} style={styles.row}>
              <View style={styles.name}>
                <AppText>{game.title}</AppText>
                <AppText variant="small">{describeGame(game, now)}</AppText>
              </View>
              <Button
                label="+"
                kind="quiet"
                small
                accessibilityLabel={`Add ${game.title} to Up next`}
                onPress={() => {
                  // Or it would say that no game has that name.
                  setTyped('');
                  void attempt(journal.setQueued(game.id, true));
                }}
              />
            </View>
          ))}
          {moreLabel && <Button label={moreLabel} kind="quiet" onPress={showMore} />}
        </Panel>
      )}
      {menu.menu}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
});
