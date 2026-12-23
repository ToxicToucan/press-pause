import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { PinnedEntries, writeEntry } from '@/components/entries';
import { describeGame, openGame } from '@/components/game-card';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Panes } from '@/components/panes';
import { PauseMark } from '@/components/pause-mark';
import { openRecap } from '@/components/session-list';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { Timer } from '@/components/timer';
import { appInfo } from '@/config/app-info';
import { describeDay } from '@/domain/dates';
import { filterGames, upNext } from '@/domain/library';
import { useGames, useInbox, usePinned, useRunningGame } from '@/state/journal-provider';
import { space } from '@/theme';
import { useLargeText } from '@/theme/layout';

const addGame = () => router.push('/add-game');

export default function HomeScreen() {
  const largeText = useLargeText();
  const everyGame = useGames();
  const running = useRunningGame();
  const pinned = usePinned();
  const thoughts = useInbox();
  const games = everyGame && filterGames(everyGame, 'all');
  if (!games || running === undefined) return <Screen />;

  if (games.length === 0) {
    return (
      <Screen>
        <View style={styles.welcome}>
          <PauseMark height={80} />
          <AppText variant="screenTitle">{appInfo.tagline}</AppText>
          <AppText tone="textMuted">
            Start with a game you&apos;re playing, or one you put down ages ago. A title is enough.
          </AppText>
        </View>
        <Button label="Add a game" onPress={addGame} />
      </Screen>
    );
  }

  // The game with the timer on comes first, then the ones being played, then the newest.
  const isOn = ({ id }: { id: string }) => Number(id === running?.gameId);
  const playing = filterGames(games, 'playing').sort(
    (a, b) => isOn(b) - isOn(a) || b.updatedAt.localeCompare(a.updatedAt),
  );
  const queue = upNext(games);
  const newest = playing[0] ?? games[0];
  const others = [...playing, ...games.filter((game) => !playing.includes(game))].slice(1);
  return (
    <Screen wide>
      <View style={styles.brand}>
        <PauseMark />
        <AppText variant="control" style={styles.name}>
          {appInfo.name}
        </AppText>
        <Button
          label="Inbox"
          accessibilityLabel={`Inbox${thoughts?.length ? `, ${thoughts.length}` : ''}`}
          kind="quiet"
          small
          onPress={() => router.push('/inbox')}
        />
        <Button
          label="Search"
          accessibilityLabel="Search your journal"
          kind="quiet"
          small
          onPress={() => router.push('/search')}
        />
      </View>

      <Panes
        first={
          <Panel
            main
            label={playing.length > 0 ? 'Now playing' : 'Latest game'}
            note={playing.length > 0 ? undefined : describeDay(newest.createdAt)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${newest.title}`}
              onPress={() => openGame(newest.id)}
              style={({ pressed }) => [
                styles.latest,
                largeText && styles.stacked,
                pressed && styles.pressed,
              ]}>
              <View style={styles.cover}>
                <Cover game={newest} />
              </View>
              <View style={!largeText && styles.latestTitle}>
                <AppText variant="cardTitle" numberOfLines={5}>
                  {newest.title}
                </AppText>
                <AppText variant="small">{describeGame(newest)}</AppText>
              </View>
            </Pressable>
            <Timer gameId={newest.id} />
            <View style={styles.actions}>
              <View style={styles.action}>
                <Button
                  label="Where was I?"
                  accessibilityLabel={`Where was I in ${newest.title}?`}
                  onPress={() => openRecap(newest.id)}
                />
              </View>
              <View style={styles.action}>
                <Button
                  label="+ Note"
                  kind="quiet"
                  accessibilityLabel={`Write a note for ${newest.title}`}
                  onPress={() => writeEntry({ id: newest.id, kind: 'note' })}
                />
              </View>
            </View>
          </Panel>
        }
        second={
          (others.length > 0 || Boolean(pinned?.length) || queue.length > 0) && (
            <>
              {pinned && pinned.length > 0 && <PinnedEntries entries={pinned} games={games} />}
              {queue.length > 0 && (
                <Panel label="Up next" note={String(queue.length)}>
                  <View>
                    {queue.slice(0, 3).map((game) => (
                      <LinkRow key={game.id} label={game.title} onPress={() => openGame(game.id)} />
                    ))}
                  </View>
                  <Button
                    label={queue.length > 3 ? `See all ${queue.length}` : 'Change the order'}
                    kind="quiet"
                    onPress={() => router.push('/up-next')}
                  />
                </Panel>
              )}
              {others.length > 0 && (
                <Panel label="More games" note={String(others.length)}>
                  {others.slice(0, 4).map((game) => (
                    <Pressable
                      key={game.id}
                      accessibilityRole="button"
                      accessibilityLabel={game.title}
                      onPress={() => openGame(game.id)}
                      style={({ pressed }) => [styles.other, pressed && styles.pressed]}>
                      <Row label={game.title} value={describeGame(game)} />
                    </Pressable>
                  ))}
                </Panel>
              )}
            </>
          )
        }
      />

      <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" onPress={addGame} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, justifyContent: 'center', gap: space.lg },
  // Buttons move to the next line when large text leaves no room.
  brand: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  name: { flexGrow: 1, flexShrink: 1 },
  latest: { flexDirection: 'row', gap: space.md },
  cover: { width: 112 },
  stacked: { flexDirection: 'column' },
  latestTitle: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
  other: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
