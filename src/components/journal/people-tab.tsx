/** The Characters tab. */

import { useState } from 'react';

import { AppText } from '@/components/ui/app-text';
import { BoardBox } from '@/components/people-board/connections';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FromPicture } from '@/components/pictures/from-picture';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Thumbnail } from '@/components/pictures/photo-list';
import { namesOf, searchPeople } from '@/domain/world/person';
import { placePath } from '@/domain/world/place';
import { useBoard, useEntries, usePeople, usePlaces } from '@/state/records';

import { openBoard, openPerson, writePerson } from './game-routes';

const filters = { all: 'All', person: 'People', group: 'Groups' } as const;
/** With this few, everyone is in view and there is nothing to search. */
const fewPeople = 6;
type Filter = keyof typeof filters;

/** Everyone met in a game. */
export function PeopleTab({ gameId: id }: { gameId: string }) {
  const people = usePeople(id);
  const places = usePlaces(id);
  const entries = useEntries(id);
  const board = useBoard(id);
  const [typed, setTyped] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  if (!people || !places || !entries || !board) return null;

  // With only a few people a search field is in the way.
  const searches = people.length > fewPeople;
  const shown = searchPeople(people, searches ? typed : '').filter(
    ({ kind }) => !searches || filter === 'all' || kind === filter,
  );
  const goalsFor = (personId: string) => {
    const open = entries.filter(
      ({ kind, doneAt, personIds }) => kind === 'todo' && !doneAt && personIds.includes(personId),
    ).length;
    return open > 0 ? `${open} to do` : undefined;
  };
  return (
    <>
      <Panel main fills label="Characters" note={people.length > 0 ? String(shown.length) : undefined}>
        <FromPicture gameId={id} kind="person">
          <Button label="+ Character or group" kind="quiet" onPress={() => writePerson(id)} />
        </FromPicture>
        {searches && (
          <>
            <Field
              label="Find by any name"
              finds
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
        {people.length > 1 && board.cards.length === 0 && (
          <Button label="Connect them on a board" kind="quiet" onPress={() => openBoard(id)} />
        )}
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
      <BoardBox gameId={id} />
    </>
  );
}
