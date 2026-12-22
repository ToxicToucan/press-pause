import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Cover } from '@/components/cover';
import { nextCover } from '@/components/cover-art';
import { EntryList } from '@/components/entry-list';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Panes } from '@/components/panes';
import { Rating } from '@/components/rating';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { openRecap, SessionList, writeStop } from '@/components/session-list';
import { useUndo } from '@/components/undo';
import { openPeople, openPlaces } from '@/components/world-links';
import { genres, ownerships, playStates, type PlayState } from '@/domain/game';
import { useGame, useJournal, usePeople, usePlaces } from '@/state/journal-provider';
import { space } from '@/theme';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'));

const formatDay = (instant: string) =>
  new Date(instant).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const places = usePlaces(id);
  const people = usePeople(id);
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);

  if (game === undefined) return <Screen />;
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

  const { title } = game;
  const remove = () =>
    attempt(
      games.remove(id).then(() => {
        offerUndo(`Deleted ${title}`, () => games.restore(id));
        goBack();
      }),
    );

  const details = [
    ['Platform', game.platform],
    ['Genre', game.genre && genres[game.genre]],
    ['Released', game.releaseYear && String(game.releaseYear)],
    ['Region', game.region],
    ['Official title', game.officialTitle],
    ['Your copy', game.ownership && ownerships[game.ownership]],
    ['Added', formatDay(game.createdAt)],
  ].filter((detail): detail is [string, string] => Boolean(detail[1]));

  return (
    <Screen wide>
      <BackLink onPress={goBack} />
      <View>
        <AppText variant="screenTitle">{game.title}</AppText>
        {game.archivedAt && <AppText variant="small">Archived. Hidden from Home and Library.</AppText>}
      </View>
      <Panes
        first={
          <>
            <View style={styles.actions}>
              <View style={styles.action}>
                <Button label="Where was I?" onPress={() => openRecap(id)} />
              </View>
              <View style={styles.action}>
                <Button label="I'm stopping" kind="quiet" onPress={() => writeStop(id)} />
              </View>
            </View>
            <EntryList game={game} />
            <Panel label="Places and characters">
              <View>
                <LinkRow
                  label="Places"
                  value={places?.length ? String(places.length) : undefined}
                  onPress={() => openPlaces(id)}
                />
                <LinkRow
                  label="Characters"
                  value={people?.length ? String(people.length) : undefined}
                  onPress={() => openPeople(id)}
                />
              </View>
            </Panel>
            <SessionList gameId={id} />
            <Rating game={game} onChange={set} />
            <Panel label="Status">
              {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
              <Chips accessibilityRole="radiogroup">
                {(Object.keys(playStates) as PlayState[]).map((playState) => (
                  <Chip
                    key={playState}
                    role="radio"
                    label={playStates[playState]}
                    selected={game.playState === playState}
                    onPress={() => set({ playState })}
                  />
                ))}
              </Chips>
              <View style={styles.flags}>
                <AppText variant="small">Lists</AppText>
                <Chips>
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
                </Chips>
              </View>
            </Panel>
          </>
        }
        second={
          <>
            <Panel label="Details">
              <View style={styles.details}>
                <View style={styles.cover}>
                  <Cover game={game} />
                </View>
                <View style={styles.facts}>
                  {details.map(([label, value]) => (
                    <Row key={label} label={label} value={value} />
                  ))}
                </View>
              </View>
              <Button
                label="Another picture"
                kind="quiet"
                onPress={() => attempt(games.setCover(id, nextCover(game)))}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
  flags: { gap: space.sm },
  details: { flexDirection: 'row', gap: space.md },
  cover: { width: 112 },
  facts: { flex: 1, gap: space.sm },
});
