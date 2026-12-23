import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Choices } from '@/components/choices';
import { Cover } from '@/components/cover';
import { EntryList } from '@/components/entry-list';
import { Fact } from '@/components/fact';
import { FindList } from '@/components/find-list';
import { GameBackdrop } from '@/components/game-backdrop';
import { BackPlate, GameBanner, TimerPlate, useBannerClock } from '@/components/game-banner';
import { LinkRow } from '@/components/link-row';
import { GameLinks } from '@/components/links';
import { Panel } from '@/components/panel';
import { Panes } from '@/components/panes';
import { PhotoList } from '@/components/photo-list';
import { Rating } from '@/components/rating';
import { RecapBox } from '@/components/recap-box';
import { Screen } from '@/components/screen';
import { SessionButton } from '@/components/session-button';
import { openRecap } from '@/components/session-list';
import { Shortcuts } from '@/components/shortcuts';
import { StatusChoices } from '@/components/status-menu';
import { useUndo } from '@/components/undo';
import { openPeople, openPlaces } from '@/components/world-links';
import { describeCopy, formats, genres, ownerships, priorities } from '@/domain/game';
import {
  useCollections,
  useCopies,
  useGame,
  useGamePicture,
  useJournal,
  usePeople,
  usePlaces,
  useSections,
} from '@/state/journal-provider';
import { shareFile } from '@/state/backup-files';
import { wholeGame } from '@/domain/photo';
import { sections, toSections, type SectionId } from '@/domain/sections';
import { readableCopy } from '@/storage/readable';
import { space, useTheme } from '@/theme';
import { useLayout } from '@/theme/layout';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'));

const formatDay = (instant: string) =>
  new Date(instant).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** The title without anything a file name can't have. */
const fileName = (title: string) =>
  title
    .replace(/[\\/:*?"<>|\s]+/g, ' ')
    .trim()
    .slice(0, 60) || 'Game';

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const journal = useJournal();
  const { games } = journal;
  const collections = useCollections();
  const copies = useCopies(id);
  const game = useGame(id);
  const places = usePlaces(id);
  const people = usePeople(id);
  const offerUndo = useUndo();
  const { twoPane } = useLayout();
  const { statusBar } = useTheme();
  const clock = useBannerClock();
  const picture = useGamePicture();
  const [pastBanner, setPastBanner] = useState(false);
  const shared = useSections();
  const [showHidden, setShowHidden] = useState(false);
  const [failed, setFailed] = useState(false);

  if (game === undefined || !picture || !shared) return <Screen />;
  if (game === null) {
    return (
      <Screen>
        <AppText variant="screenTitle">This game isn&apos;t in your library</AppText>
        <Button label="Go to Library" onPress={() => router.replace('/library')} />
      </Screen>
    );
  }

  async function attempt(save: Promise<unknown>) {
    setFailed(false);
    try {
      await save;
    } catch {
      setFailed(true);
    }
  }

  const set = (change: Parameters<typeof games.setStatus>[1]) => attempt(games.setStatus(id, change));

  const changePicture = () => router.push({ pathname: '/game/[id]/picture', params: { id } });
  const openCopy = (copy?: string) => router.push({ pathname: '/game/[id]/copy', params: { id, copy } });
  const { title } = game;
  const remove = () =>
    attempt(
      games.remove(id).then(() => {
        offerUndo(`Deleted ${title}`, () => games.restore(id));
        goBack();
      }),
    );

  const hasBanner = picture !== 'backdrop';
  const details = [
    ['Platform', game.platform],
    ['Genre', game.genre && genres[game.genre]],
    ['Released', game.releaseYear && String(game.releaseYear)],
    ['Region', game.region],
    ['Official title', game.officialTitle],
    ['Your copy', game.ownership && ownerships[game.ownership]],
    ['Kind of copy', game.format && formats[game.format]],
    ['Where it is', game.store],
    ['Added', formatDay(game.createdAt)],
  ].filter((detail): detail is [string, string] => Boolean(detail[1]));

  const arrangement = game.sections === null ? shared : toSections(game.sections);
  const hidden = arrangement.filter(({ shown }) => !shown).map((section) => section.id);
  const visible = arrangement.filter(({ shown }) => shown || showHidden).map((section) => section.id);
  // Places and characters share a window when they are next to each other.
  const [placesAt, peopleAt] = [visible.indexOf('places'), visible.indexOf('people')];
  const inOneWindow = placesAt >= 0 && peopleAt >= 0 && Math.abs(placesAt - peopleAt) === 1;
  const second = placesAt < peopleAt ? 'people' : 'places';
  const groups = inOneWindow ? visible.filter((part) => part !== second) : visible;

  const placesRow = (
    <LinkRow
      label="Places"
      value={places?.length ? String(places.length) : undefined}
      onPress={() => openPlaces(id)}
    />
  );
  const peopleRow = (
    <LinkRow
      label="Characters"
      value={people?.length ? String(people.length) : undefined}
      onPress={() => openPeople(id)}
    />
  );
  const world = (
    <Panel label="Places and characters">
      <View>
        {second === 'people' ? placesRow : peopleRow}
        {second === 'people' ? peopleRow : placesRow}
      </View>
    </Panel>
  );
  const parts: Record<SectionId, ReactNode> = {
    journal: <EntryList game={game} />,
    places: inOneWindow ? world : <Panel label="Places">{placesRow}</Panel>,
    people: inOneWindow ? world : <Panel label="Characters">{peopleRow}</Panel>,
    finds: <FindList gameId={id} />,
    photos: <PhotoList gameId={id} owner={wholeGame} />,
    links: <GameLinks gameId={id} />,
    stops: <RecapBox gameId={id} />,
    rating: <Rating game={game} onChange={set} />,
    status: (
      <Panel label="Status">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <StatusChoices value={game.playState} onChange={(playState) => set({ playState })} />
        <View style={styles.flags}>
          <AppText variant="small">Lists</AppText>
          <Chips>
            <Chip
              role="checkbox"
              label="Up next"
              selected={game.queuePosition !== null}
              onPress={() => attempt(games.setQueued(id, game.queuePosition === null))}
            />
            <Chip
              role="checkbox"
              label="Favorite"
              selected={game.favorite}
              onPress={() => set({ favorite: !game.favorite })}
            />
            <Chip
              role="checkbox"
              label="Want to play"
              selected={game.wantsToPlay}
              onPress={() => set({ wantsToPlay: !game.wantsToPlay })}
            />
            <Chip
              role="checkbox"
              label="Want to buy"
              selected={game.wantsToBuy}
              onPress={() => set({ wantsToBuy: !game.wantsToBuy })}
            />
            <Chip
              role="checkbox"
              label="Want to replay"
              selected={game.wantsReplay}
              onPress={() => set({ wantsReplay: !game.wantsReplay })}
            />
          </Chips>
        </View>
        <Choices
          label="Priority"
          options={priorities}
          value={game.priority}
          onChange={(priority) => set({ priority })}
        />
        <View style={styles.flags}>
          <AppText variant="small">Collections</AppText>
          <Chips>
            {collections?.map((collection) => {
              const isIn = game.collectionIds.includes(collection.id);
              return (
                <Chip
                  key={collection.id}
                  role="checkbox"
                  label={collection.name}
                  selected={isIn}
                  onPress={() => attempt(journal.collections.toggle(collection.id, id, !isIn))}
                />
              );
            })}
          </Chips>
          <Button
            label="New collection"
            kind="quiet"
            small
            onPress={() => router.push({ pathname: '/collection', params: { game: id } })}
          />
        </View>
      </Panel>
    ),
  };

  return (
    <Screen
      wide
      banner={hasBanner && <GameBanner game={game} onBack={goBack} />}
      backdrop={!hasBanner && <GameBackdrop game={game} />}
      under={picture === 'both' && <GameBackdrop game={game} underBanner />}
      onScroll={({ nativeEvent }) => setPastBanner(nativeEvent.contentOffset.y > 90)}>
      {/* The picture is dark behind the clock, whatever the theme. */}
      <Stack.Screen options={{ statusBarStyle: hasBanner && clock && !pastBanner ? 'light' : statusBar }} />
      {!hasBanner && (
        <View style={styles.top}>
          <BackPlate onPress={goBack} />
          {!twoPane && <TimerPlate gameId={id} />}
        </View>
      )}
      <View style={styles.top}>
        <View style={styles.title}>
          <AppText variant="screenTitle">{game.title}</AppText>
          {game.archivedAt && (
            // Muted text would be hard to read on the backdrop.
            <AppText variant="small" tone="onBackground">
              Archived. Hidden from Home and Library.
            </AppText>
          )}
        </View>
        {!hasBanner && twoPane && <TimerPlate gameId={id} />}
      </View>
      <Panes
        first={
          <>
            <View style={styles.actions}>
              <View style={styles.action}>
                <SessionButton game={game} small={twoPane} />
              </View>
              {hidden.includes('stops') && (
                // Hiding the box leaves a way to what it held.
                <View style={styles.action}>
                  <Button label="Recap" kind="quiet" small={twoPane} onPress={() => openRecap(id)} />
                </View>
              )}
            </View>
            <Shortcuts game={game} />
            {groups.map((group) => (
              <Fragment key={group}>{parts[group]}</Fragment>
            ))}
            {hidden.length > 0 && !showHidden && (
              <Button
                label={`Show ${hidden.length} hidden`}
                kind="quiet"
                accessibilityLabel={`Show what is hidden: ${hidden.map((part) => sections[part]).join(', ')}`}
                onPress={() => setShowHidden(true)}
              />
            )}
            <Button
              label="Arrange this page"
              kind="quiet"
              onPress={() => router.push({ pathname: '/sections', params: { game: id } })}
            />
          </>
        }
        second={
          <>
            <Panel label="Details">
              <View style={styles.details}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change the picture"
                  onPress={changePicture}
                  style={({ pressed }) => [styles.cover, pressed && { opacity: 0.6 }]}>
                  <Cover game={game} />
                </Pressable>
                <View style={styles.facts}>
                  {details.map(([label, value]) => (
                    <Fact key={label} label={label} value={value} />
                  ))}
                </View>
              </View>
              {copies && copies.length > 1 && (
                <View>
                  <AppText variant="small">Other copies</AppText>
                  {copies.slice(1).map((copy) => (
                    <LinkRow
                      key={copy.id}
                      label={describeCopy(copy) || 'Nothing written yet'}
                      onPress={() => openCopy(copy.id)}
                    />
                  ))}
                </View>
              )}
              <Button label="Add another copy" kind="quiet" onPress={() => openCopy()} />
              <Button label="Change picture" kind="quiet" onPress={changePicture} />
              <Button
                label="Share as text"
                kind="quiet"
                accessibilityHint="Makes a file without anything you hid."
                onPress={() =>
                  attempt(readableCopy(journal, id).then((text) => shareFile(fileName(title), 'md', text)))
                }
              />
              <Button
                label="Edit"
                kind="quiet"
                accessibilityLabel={`Edit ${game.title}`}
                onPress={() => router.push({ pathname: '/game/[id]/edit', params: { id } })}
              />
            </Panel>
            <Button
              label={game.archivedAt ? 'Bring back from archive' : 'Archive'}
              kind="quiet"
              onPress={() => set({ archived: !game.archivedAt })}
            />
            <Button
              label="Delete game"
              kind="quiet"
              accessibilityHint="Moves the game and its notes to Deleted games. You can undo it."
              onPress={remove}
            />
          </>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
  flags: { gap: space.sm },
  details: { flexDirection: 'row', gap: space.md },
  cover: { width: 112 },
  facts: { flex: 1, gap: space.sm },
});
