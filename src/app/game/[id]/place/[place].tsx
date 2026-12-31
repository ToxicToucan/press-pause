/** The page of a place. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Entries } from '@/components/journal/entries';
import { WriteButtons } from '@/components/journal/entry-list';
import { HideButton, HiddenNotice } from '@/components/journal/spoilers';
import { LinkRow } from '@/components/ui/link-row';
import { LinksAbout } from '@/components/journal/links';
import { OnTheMap } from '@/components/maps/maps-box';
import { Panel } from '@/components/page/panel';
import { Panes } from '@/components/page/panes';
import { PhotoList } from '@/components/pictures/photo-list';
import { Passages, ReadingPage, useReading } from '@/components/read/reading';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { openPerson, openPlace, openPlaces, writePlace } from '@/components/journal/game-routes';
import { placeDocument } from '@/domain/writing/document';
import { placeIdsOf } from '@/domain/journal/entry';
import { isInside, placeChain, placePath } from '@/domain/world/place';
import { nothingToRead, readPlace } from '@/domain/writing/reading';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGame, usePeople, usePlaces, useRevealed } from '@/state/records';

/** The page of a place: what was written there, the places inside it, and who is there. */
export default function PlaceScreen() {
  const { id, place: placeId } = useLocalSearchParams<{ id: string; place: string }>();
  const journal = useJournal();
  const game = useGame(id);
  const places = usePlaces(id);
  const entries = useEntries(id);
  const people = usePeople(id);
  const saved = places?.find((item) => item.id === placeId);
  const revealed = useRevealed('place', saved);
  const { record: place } = revealed;
  const words = place ? readPlace(place) : nothingToRead;
  const reading = useReading(words);
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  if (!game || !places || !entries || !people) return <Screen />;

  const goBack = () => leavePage(() => openPlaces(id));
  if (saved && place === undefined) return <Screen />;
  if (!saved || !place) {
    return (
      <Screen>
        <BackLink onPress={goBack} />
        <AppText variant="screenTitle">This place isn&apos;t in your journal</AppText>
      </Screen>
    );
  }

  // What is in a room of this place counts as being here too.
  const here = entries.filter((entry) => placeIdsOf(entry).some((at) => isInside(at, place.id, places)));
  const rooms = places.filter(({ parentId }) => parentId === place.id);
  const locals = people.filter((person) => isInside(person.placeId, place.id, places));

  async function remove() {
    setFailed(false);
    try {
      await journal.places.remove(placeId);
      offerUndo(`Deleted ${saved?.name}`, () => journal.places.restore(placeId));
      leavePage(() => openPlaces(id));
    } catch {
      setFailed(true);
    }
  }

  return (
    <ReadingPage
      wide
      title={place.name}
      heading={
        <View>
          <AppText variant="screenTitle">{place.name}</AppText>
          {placeChain(place.parentId, places).length > 0 && (
            <AppText variant="small">{`In ${placePath(place.parentId, places)}`}</AppText>
          )}
          {place.aliases.length > 0 && (
            <AppText variant="small">{`Also called ${place.aliases.join(', ')}`}</AppText>
          )}
        </View>
      }
      reading={reading}
      onBack={goBack}
      onEdit={() => writePlace(id, { place: place.id })}
      file={placeDocument(saved, places, game.title)}
      leavesOut={saved.hidden.length > 0}>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <Panes
        first={
          <>
            <HiddenNotice kind="place" record={saved} revealed={revealed} />
            {words.passages.length > 0 && (
              <Panel label="About">
                <Passages gameId={game.id} {...reading} passages={words.passages} />
              </Panel>
            )}
            <Panel
              main
              list={here.length}
              label="Notes and to-dos"
              note={here.length > 0 ? String(here.length) : undefined}>
              <WriteButtons id={id} place={place.id} />
              {here.length === 0 && <AppText tone="textMuted">Nothing written about this place yet.</AppText>}
              <Entries
                entries={here}
                all={entries}
                people={people}
                said={placePath(place.id, places) ?? undefined}
              />
            </Panel>
          </>
        }
        second={
          <>
            <OnTheMap gameId={id} kind="place" id={place.id} />
            {rooms.length > 0 && (
              <Panel label="Inside">
                {rooms.map((room) => (
                  <LinkRow key={room.id} label={room.name} onPress={() => openPlace(id, room.id)} />
                ))}
              </Panel>
            )}
            {locals.length > 0 && (
              <Panel label="Characters here">
                {locals.map((person) => (
                  <LinkRow
                    key={person.id}
                    label={person.name}
                    about={person.status}
                    onPress={() => openPerson(id, person.id)}
                  />
                ))}
              </Panel>
            )}
            <Button
              label="+ Place inside this one"
              kind="quiet"
              onPress={() => writePlace(id, { parent: place.id })}
            />
            <PhotoList gameId={id} owner={{ personId: null, placeId: place.id, entryId: null }} />
            <LinksAbout
              game={game}
              owner={{ personId: null, placeId: place.id, entryId: null }}
              name={saved.hidden.includes('name') && !revealed.isOpen ? undefined : place.name}
            />
            <HideButton kind="place" record={saved} />
            <Button
              label="Delete place"
              kind="quiet"
              accessibilityHint="What you wrote here stays in the journal, without a place."
              onPress={remove}
            />
          </>
        }
      />
    </ReadingPage>
  );
}
