/** The page of a character or a group. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { ConnectionsOf } from '@/components/people-board/connections';
import { Entries } from '@/components/journal/entries';
import { WriteButtons } from '@/components/journal/entry-list';
import { Fact } from '@/components/ui/fact';
import { HideButton, HiddenNotice } from '@/components/journal/spoilers';
import { LinkRow } from '@/components/ui/link-row';
import { LinksAbout } from '@/components/journal/links';
import { OnTheMap } from '@/components/maps/maps-box';
import { Panel } from '@/components/page/panel';
import { Panes } from '@/components/page/panes';
import { PhotoList, Thumbnail } from '@/components/pictures/photo-list';
import { Passages, ReadingPage, useReading } from '@/components/read/reading';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { openPeople, openPerson, openPlace, writePerson } from '@/components/journal/game-routes';
import { personDocument } from '@/domain/writing/document';
import { namesOf, personKinds, type Person } from '@/domain/world/person';
import { placePath } from '@/domain/world/place';
import { factsOf, nothingToRead, readPerson } from '@/domain/writing/reading';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGame, usePeople, usePlaces, useRevealed } from '@/state/records';
import { space } from '@/theme';

/** The page of a character: who they are, what was written about them, and who they are connected to. */
export default function PersonScreen() {
  const { id, person: personId } = useLocalSearchParams<{ id: string; person: string }>();
  const journal = useJournal();
  const game = useGame(id);
  const people = usePeople(id);
  const places = usePlaces(id);
  const entries = useEntries(id);
  const saved = people?.find((item) => item.id === personId);
  const revealed = useRevealed('person', saved);
  const { record: person } = revealed;
  const words = person ? readPerson(person) : nothingToRead;
  const reading = useReading(words);
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  if (!game || !people || !places || !entries) return <Screen />;

  const goBack = () => leavePage(() => openPeople(id));
  if (saved && person === undefined) return <Screen />;
  if (!saved || !person) {
    return (
      <Screen>
        <BackLink onPress={goBack} />
        <AppText variant="screenTitle">They aren&apos;t in your journal</AppText>
      </Screen>
    );
  }

  const about = entries.filter(({ personIds }) => personIds.includes(person.id));
  const { placeId } = person;
  const place = placePath(placeId, places);
  const facts = factsOf(person);
  const hasDetails = facts.length > 0 || place || words.passages.length > 0;

  async function remove() {
    setFailed(false);
    try {
      await journal.people.remove(personId);
      offerUndo(`Deleted ${saved?.name}`, () => journal.people.restore(personId));
      leavePage(() => openPeople(id));
    } catch {
      setFailed(true);
    }
  }

  // A box with characters, such as the members of a group. Without any there is no box.
  const list = (label: string, shown: Person[]) =>
    shown.length > 0 && (
      <Panel label={label}>
        {shown.map((item) => (
          <LinkRow
            key={item.id}
            label={item.name}
            about={item.status}
            picture={item.portrait && <Thumbnail code={item.portrait} size={44} />}
            onPress={() => openPerson(id, item.id)}
          />
        ))}
      </Panel>
    );

  return (
    <ReadingPage
      wide
      title={person.name}
      heading={
        <View style={styles.top}>
          {person.portrait && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Move and zoom the portrait"
              // That page only knows what isn't hidden.
              disabled={saved.hidden.includes('portrait')}
              onPress={() =>
                router.push({
                  pathname: '/game/[id]/crop',
                  params: { id, use: 'portrait', person: personId },
                })
              }>
              <Thumbnail code={person.portrait} size={96} />
            </Pressable>
          )}
          <View style={styles.name}>
            <AppText variant="screenTitle">{person.name}</AppText>
            <AppText variant="small">
              {[person.kind === 'group' && personKinds.group, ...namesOf(person).slice(1)]
                .filter(Boolean)
                .join(' · ') || personKinds.person}
            </AppText>
          </View>
        </View>
      }
      reading={reading}
      onBack={goBack}
      onEdit={() => writePerson(id, person.id)}
      file={personDocument(saved, `${game.title} · ${personKinds[saved.kind]}`)}
      leavesOut={saved.hidden.length > 0}>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <Panes
        first={
          <>
            <HiddenNotice kind="person" record={saved} revealed={revealed} />
            {hasDetails && (
              <Panel label="About">
                <Passages
                  gameId={game.id}
                  {...reading}
                  passages={words.passages.filter(({ id: part }) => part === 'description')}
                />
                {facts.map(([label, value]) => (
                  <Fact key={label} label={label} value={value} />
                ))}
                {placeId && place && (
                  <LinkRow label={place} about="Where to find them" onPress={() => openPlace(id, placeId)} />
                )}
                <Passages
                  gameId={game.id}
                  {...reading}
                  passages={words.passages.filter(({ id: part }) => part === 'notes')}
                />
              </Panel>
            )}
            <Panel
              main
              list={about.length}
              label="Notes and to-dos"
              note={about.length > 0 ? String(about.length) : undefined}>
              <WriteButtons id={id} person={person.id} />
              {about.length === 0 && (
                <AppText tone="textMuted">
                  Write what they want, what you owe them, or what they said. A to-do can count things.
                </AppText>
              )}
              <Entries entries={about} all={entries} people={people} said={person.name} />
            </Panel>
          </>
        }
        second={
          <>
            {list(
              'Members',
              people.filter(({ groupIds }) => groupIds.includes(person.id)),
            )}
            {list(
              'Used to be in this group',
              people.filter(({ formerGroupIds }) => formerGroupIds.includes(person.id)),
            )}
            {list(
              'Groups',
              people.filter((item) => person.groupIds.includes(item.id)),
            )}
            {list(
              'Used to be in',
              people.filter((item) => person.formerGroupIds.includes(item.id)),
            )}
            {(revealed.isOpen || !saved.hidden.includes('connections')) && (
              <ConnectionsOf gameId={id} personId={person.id} isRevealed={revealed.isOpen} />
            )}
            <OnTheMap gameId={id} kind="person" id={person.id} />
            <PhotoList gameId={id} owner={{ personId: person.id, placeId: null, entryId: null }} />
            <LinksAbout
              game={game}
              owner={{ personId: person.id, placeId: null, entryId: null }}
              name={
                saved.hidden.includes('name') && !revealed.isOpen
                  ? undefined
                  : (person.officialName ?? person.name)
              }
            />
            <HideButton kind="person" record={saved} />
            <Button
              label={person.kind === 'group' ? 'Delete group' : 'Delete character'}
              kind="quiet"
              accessibilityHint="Notes and to-dos about them stay in the journal."
              onPress={remove}
            />
          </>
        }
      />
    </ReadingPage>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { flex: 1 },
});
