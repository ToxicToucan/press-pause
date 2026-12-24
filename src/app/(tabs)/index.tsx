import { router, useScrollToTop } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Box } from '@/components/box';
import { useHold } from '@/components/box-context';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { PinnedEntries, writeEntry } from '@/components/entries';
import { describeGame, openGame } from '@/components/game-card';
import { ArrangeBar, useArranging } from '@/components/arrange';
import { useKeptPlace } from '@/components/kept-place';
import { LinkRow } from '@/components/link-row';
import { startMemo } from '@/components/memo-button';
import { MicIcon } from '@/components/mic-icon';
import { Panel } from '@/components/panel';
import { liftedPane, Panes } from '@/components/panes';
import { PauseMark } from '@/components/pause-mark';
import { buttonRow, SessionButtons } from '@/components/session-button';
import { openListen, openRecap } from '@/components/session-list';
import { Screen } from '@/components/screen';
import { Shortcuts } from '@/components/shortcuts';
import { StatusBadge } from '@/components/status-menu';
import { Timer } from '@/components/timer';
import { useStartTour } from '@/components/tour';
import type { Game } from '@/domain/game';
import { appInfo } from '@/config/app-info';
import { canDictate } from '@/state/dictation';
import { useUndo } from '@/components/undo';
import {
  fromParts,
  homeBoxes,
  moveBox,
  movesFor,
  placeBox,
  setShown,
  type HomeBoxId,
  type Part,
} from '@/domain/boxes';
import { describeDay } from '@/domain/dates';
import { filterGames, upNext } from '@/domain/library';
import { latestSession } from '@/domain/recap';
import {
  useClosedBoxes,
  useCollections,
  useGames,
  useHomeBoxes,
  useInbox,
  useJournal,
  useOpenSessions,
  usePhotoRoom,
  usePinned,
  useRunningGame,
  useSessions,
} from '@/state/journal-provider';
import { space } from '@/theme';
import { useLargeText } from '@/theme/layout';

const openQueue = () => router.push('/up-next');
const addGame = () => router.push('/add-game');

/** Smaller for a title with a long word in it, which would break in the middle beside the cover. */
function fitted(title: string) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  if (longest <= 9) return undefined;
  const size = Math.max(15, Math.floor((22 * 9) / longest));
  return { fontSize: size, lineHeight: size + 6 };
}

/** The cover and title of the first game. */
function LatestGame({ game }: { game: Game }) {
  const largeText = useLargeText();
  const hold = useHold();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${game.title}`}
      onPress={() => openGame(game.id)}
      onLongPress={hold}
      style={({ pressed }) => [styles.latest, largeText && styles.stacked, pressed && styles.pressed]}>
      <View style={styles.cover}>
        <Cover game={game} />
      </View>
      <View style={!largeText && styles.latestTitle}>
        <AppText variant="cardTitle" numberOfLines={5} style={fitted(game.title)}>
          {game.title}
        </AppText>
        <AppText variant="small">{describeGame(game)}</AppText>
      </View>
    </Pressable>
  );
}

/** The last stopping point in a line or two. It opens the rest. */
function LeftOff({ gameId }: { gameId: string }) {
  const hold = useHold();
  const session = latestSession(useSessions(gameId) ?? []);
  if (!session) return null;
  const { place, doing, nextStep, notes } = session;
  const where = [place, doing].filter(Boolean).join(': ');
  const lines = [where || notes, nextStep && `Next: ${nextStep}`].filter(Boolean);
  if (lines.length === 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Where you left off. ${lines.join('. ')}`}
      onPress={() => openRecap(gameId)}
      onLongPress={hold}
      style={({ pressed }) => [styles.other, pressed && styles.pressed]}>
      <AppText variant="small">Where you left off</AppText>
      {lines.map((line) => (
        <AppText key={line} numberOfLines={2}>
          {line}
        </AppText>
      ))}
    </Pressable>
  );
}

export default function HomeScreen() {
  const everyGame = useGames();
  const running = useRunningGame();
  const pinned = usePinned();
  const thoughts = useInbox();
  const open = useOpenSessions();
  const collections = useCollections();
  const room = usePhotoRoom();
  const { settings } = useJournal();
  const boxes = useHomeBoxes();
  const closed = useClosedBoxes();
  const startTour = useStartTour();
  const [showHidden, setShowHidden] = useState(false);
  const [full, setFull] = useState<HomeBoxId | null>(null);
  const { scroller, place, remember, handlers } = useKeptPlace(full !== null);
  useScrollToTop(scroller);
  const offer = useUndo();
  const arrange = (next: Part<HomeBoxId>[]) => settings.set('homeBoxes', fromParts(next));
  const arranger = useArranging({
    scroller,
    place,
    onDrop: (id, spot) => {
      const next = boxes && placeBox(boxes, id, spot);
      if (!next || next === boxes) return;
      const save = () => arrange(next);
      save().then(
        () => offer(`Moved ${homeBoxes[id as HomeBoxId]}`, () => arrange(boxes)),
        () => offer("That didn't save", save, 'Try again'),
      );
    },
  });
  const games = everyGame && filterGames(everyGame, 'all');
  if (!games || running === undefined || !open || !boxes || !closed) return <Screen scroller={scroller} />;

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
        <Button
          label="Show me around"
          kind="quiet"
          accessibilityHint="A short tour with a made-up game. You can stop it at any step."
          onPress={() => void startTour()}
        />
      </Screen>
    );
  }

  // The game with the timer on comes first, then open sessions, then the ones being played, then the newest.
  const rank = ({ id }: { id: string }) => (id === running?.gameId ? 2 : Number(open.includes(id)));
  const playing = games
    .filter((game) => game.playState === 'playing' || rank(game) > 0)
    .sort((a, b) => rank(b) - rank(a) || b.updatedAt.localeCompare(a.updatedAt));
  const queue = upNext(games);
  const newest = playing[0] ?? games[0];
  const others = [...playing, ...games.filter((game) => !playing.includes(game))].slice(1);
  const parts: Record<HomeBoxId, ReactNode> = {
    now: (
      <Panel
        main
        label={playing.length > 0 ? 'Now playing' : 'Latest game'}
        note={playing.length > 0 ? undefined : describeDay(newest.createdAt)}
        menu={[
          { label: 'Open game', onPress: () => openGame(newest.id) },
          { label: 'Listen', onPress: () => openListen(newest.id) },
          { label: '+ Note', onPress: () => writeEntry({ id: newest.id, kind: 'note' }) },
        ]}>
        <View style={styles.game}>
          <LatestGame game={newest} />
          <StatusBadge game={newest} />
        </View>
        <LeftOff gameId={newest.id} />
        <View style={buttonRow}>
          <SessionButtons small game={newest} />
        </View>
        <Timer gameId={newest.id} />
        <View style={buttonRow}>
          <View style={canDictate ? styles.pair : styles.action}>
            <Button
              label="Recap"
              kind="quiet"
              small
              accessibilityLabel={`Recap of ${newest.title}`}
              onPress={() => openRecap(newest.id)}
            />
          </View>
          <View style={canDictate ? styles.pair : styles.action}>
            <Button
              label="Listen"
              kind="quiet"
              small
              accessibilityLabel={`Listen to the recap of ${newest.title}`}
              onPress={() => openListen(newest.id)}
            />
          </View>
          <View style={canDictate ? styles.pair : styles.action}>
            <Button
              label="+ Note"
              kind="quiet"
              small
              accessibilityLabel={`Write a note for ${newest.title}`}
              onPress={() => writeEntry({ id: newest.id, kind: 'note' })}
            />
          </View>
          {canDictate && (
            <View style={canDictate ? styles.pair : styles.action}>
              <Button
                label="Voice memo"
                kind="quiet"
                small
                icon={(color) => <MicIcon color={color} />}
                accessibilityLabel={`Voice memo for ${newest.title}`}
                onPress={() => startMemo(newest.id)}
              />
            </View>
          )}
        </View>
        <Shortcuts game={newest} />
      </Panel>
    ),
    pinned: pinned && pinned.length > 0 && <PinnedEntries entries={pinned} games={games} />,
    queue: queue.length > 0 && (
      <Panel
        label="Up next"
        note={String(queue.length)}
        menu={[
          { label: 'Change the order', onPress: openQueue },
          { label: 'Pick for me', onPress: () => router.push('/pick') },
        ]}>
        <View>
          {queue.slice(0, full === 'queue' ? undefined : 3).map((game) => (
            <LinkRow key={game.id} label={game.title} onPress={() => openGame(game.id)} />
          ))}
        </View>
        <Button
          label={queue.length > 3 ? `See all ${queue.length}` : 'Change the order'}
          kind="quiet"
          onPress={openQueue}
        />
      </Panel>
    ),
    games: others.length > 0 && (
      <Panel
        label="More games"
        note={String(others.length)}
        menu={[
          { label: '+ Game', onPress: addGame },
          { label: 'Library', onPress: () => router.push('/library') },
        ]}>
        {others.slice(0, full === 'games' ? undefined : 4).map((game) => (
          <LinkRow
            key={game.id}
            label={game.title}
            about={describeGame(game)}
            onPress={() => openGame(game.id)}
          />
        ))}
      </Panel>
    ),
    journal: (
      <Panel
        label="Your journal"
        menu={[
          { label: 'Your numbers', onPress: () => router.push('/numbers') },
          { label: 'Search', onPress: () => router.push('/search') },
        ]}>
        <View>
          <LinkRow
            label="Collections"
            value={collections?.length ? String(collections.length) : undefined}
            onPress={() => router.push('/collections')}
          />
          {room && room.count > 0 && (
            <LinkRow label="Photos" value={String(room.count)} onPress={() => router.push('/photos')} />
          )}
        </View>
      </Panel>
    ),
  };
  const hidden = boxes.filter(({ id, shown }) => !shown && parts[id]);
  const visible = boxes
    .filter(({ id, shown }) => (shown || showHidden || arranger.isOn) && parts[id])
    .map(({ id }) => id);
  const show = (id: HomeBoxId) => (
    <Box
      key={id}
      id={`home.${id}`}
      part={id}
      arranger={arranger}
      closed={closed}
      moves={movesFor(id, visible)}
      onMove={(to) => arrange(moveBox(boxes, id, to, visible))}
      isHidden={hidden.some((box) => box.id === id)}
      onHide={(hide) => arrange(setShown(boxes, id, !hide))}
      isFull={full === id}
      onFull={(next) => setFull(next ? id : null)}>
      {parts[id]}
    </Box>
  );
  if (full && visible.includes(full)) {
    return (
      <Screen key="full" wide>
        {show(full)}
      </Screen>
    );
  }
  return (
    <View style={styles.page}>
      <Screen
        wide
        locked={arranger.isLocked}
        scroller={scroller}
        onScroll={({ nativeEvent }) => {
          remember(nativeEvent.contentOffset.y);
        }}
        {...handlers}>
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
          first={visible.slice(0, 1).map(show)}
          second={visible.length > 1 && visible.slice(1).map(show)}
          lifted={liftedPane(arranger.heldId, visible.slice(0, 1))}
        />

        {hidden.length > 0 && !showHidden && !arranger.isOn && (
          <Button
            label={`Show ${hidden.length} hidden`}
            kind="quiet"
            accessibilityLabel={`Show what is hidden: ${hidden.map(({ id }) => homeBoxes[id]).join(', ')}`}
            onPress={() => setShowHidden(true)}
          />
        )}
        <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" onPress={addGame} />
      </Screen>
      {arranger.isOn && <ArrangeBar onDone={arranger.stop} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  welcome: { flex: 1, justifyContent: 'center', gap: space.lg },
  // Buttons move to the next line when large text leaves no room.
  brand: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  // With large text iOS squeezes the name to one letter a line instead of moving the buttons down.
  name: { flexGrow: 1, flexShrink: 1, minWidth: '35%' },
  latest: { flex: 1, flexDirection: 'row', gap: space.md },
  cover: { width: 112 },
  stacked: { flexDirection: 'column' },
  latestTitle: { flex: 1 },
  game: { flexDirection: 'row', alignItems: 'flex-start' },
  action: { flexGrow: 1 },
  // Four of them go two in a row.
  pair: { flexGrow: 1, flexBasis: '40%' },
  other: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
