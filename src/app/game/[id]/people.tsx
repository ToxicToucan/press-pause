import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Thumbnail } from '@/components/photo-list';
import { Screen } from '@/components/screen';
import { backTo, openPerson, writePerson } from '@/components/world-links';
import { namesOf, searchPeople } from '@/domain/person';
import { placePath } from '@/domain/place';
import { useEntries, useGame, usePeople, usePlaces } from '@/state/journal-provider';

const filters = { all: 'All', person: 'People', group: 'Groups' } as const;
type Filter = keyof typeof filters;

export default function PeopleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const people = usePeople(id);
  const places = usePlaces(id);
  const entries = useEntries(id);
  const [typed, setTyped] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  if (!game || !people || !places || !entries) return <Screen />;

  const shown = searchPeople(people, typed).filter(({ kind }) => filter === 'all' || kind === filter);
  const goalsFor = (personId: string) => {
    const open = entries.filter(
      ({ kind, doneAt, personIds }) => kind === 'todo' && !doneAt && personIds.includes(personId),
    ).length;
    return open > 0 ? `${open} to do` : undefined;
  };
  return (
    <Screen>
      <BackLink onPress={() => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }))} />
      <View>
        <AppText variant="screenTitle">Characters</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>
      {people.length > 0 && (
        <>
          <Field
            label="Find by any name"
            placeholder="Nickname, real name or other names"
            value={typed}
            onChangeText={setTyped}
          />
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(filters) as Filter[]).map((name) => (
              <Chip
                key={name}
                role="radio"
                label={filters[name]}
                selected={name === filter}
                onPress={() => setFilter(name)}
              />
            ))}
          </Chips>
        </>
      )}
      <Panel main label="Who you've met" note={people.length > 0 ? String(shown.length) : undefined}>
        {people.length === 0 && (
          <AppText tone="textMuted">
            Add anyone worth remembering. A nickname like Spider Faces is fine until you learn their name.
          </AppText>
        )}
        {people.length > 0 && shown.length === 0 && <AppText tone="textMuted">Nobody matches.</AppText>}
        {shown.map((person) => (
          <LinkRow
            key={person.id}
            label={person.name}
            about={[
              person.kind === 'group' && 'Group',
              ...namesOf(person).slice(1),
              person.status,
              placePath(person.placeId, places),
            ]
              .filter(Boolean)
              .join(' · ')}
            value={goalsFor(person.id)}
            picture={person.portrait && <Thumbnail code={person.portrait} size={44} />}
            onPress={() => openPerson(id, person.id)}
          />
        ))}
      </Panel>
      <Button label="+ Character or group" kind="quiet" onPress={() => writePerson(id)} />
    </Screen>
  );
}
