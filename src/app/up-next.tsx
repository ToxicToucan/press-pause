import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { describeGame, openGame } from '@/components/game-card';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import type { Game } from '@/domain/game';
import { filterGames, moveBy, sortGames, upNext } from '@/domain/library';
import { useGames, useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

const shownAtFirst = 8;

/** The order to play things in, moved with buttons. */
export default function UpNextScreen() {
  const { games: journal } = useJournal();
  const games = useGames();
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  if (!games) return <Screen />;

  const queue = upNext(games);
  const order = queue.map(({ id }) => id);
  const others = sortGames(
    filterGames(games, 'all').filter(({ id }) => !order.includes(id)),
    'priority',
  );
  const attempt = (action: Promise<unknown>) => {
    setFailed(false);
    return action.catch(() => setFailed(true));
  };
  const remove = ({ id, title }: Game) =>
    attempt(
      journal
        .setQueued(id, false)
        .then(() => offerUndo(`Took ${title} out of Up next`, () => journal.saveQueue(order))),
    );

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/library'))} />
      <AppText variant="screenTitle">Up next</AppText>
      <Panel main label="In this order" note={queue.length > 0 ? String(queue.length) : undefined}>
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        {queue.length === 0 && (
          <AppText tone="textMuted">Nothing lined up. Pick what you want to play after this.</AppText>
        )}
        {queue.map((game, index) => (
          <View key={game.id} style={styles.row}>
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
        ))}
      </Panel>
      {others.length > 0 && (
        <Panel label="Add a game" note={String(others.length)}>
          {(showAll ? others : others.slice(0, shownAtFirst)).map((game) => (
            <View key={game.id} style={styles.row}>
              <View style={styles.name}>
                <AppText>{game.title}</AppText>
                <AppText variant="small">{describeGame(game)}</AppText>
              </View>
              <Button
                label="+"
                kind="quiet"
                small
                accessibilityLabel={`Add ${game.title} to Up next`}
                onPress={() => attempt(journal.setQueued(game.id, true))}
              />
            </View>
          ))}
          {!showAll && others.length > shownAtFirst && (
            <Button label={`Show all ${others.length}`} kind="quiet" onPress={() => setShowAll(true)} />
          )}
        </Panel>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
});
