/** Picks the people a note is about. */

import { useState } from 'react';
import { View } from 'react-native';

import { blankPerson, findPerson, searchPeople } from '@/domain/world/person';
import { useJournal } from '@/state/journal-context';
import { usePeople } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { usePickedFirst } from '@/components/ui/picked-first';

type Props = { gameId: string; personIds: string[]; onChange: (personIds: string[]) => void };

const mostShown = 8;

/** Pick who something is about. Someone new only needs a name. */
export function PeopleField({ gameId, personIds, onChange }: Props) {
  const { people: journal } = useJournal();
  const people = usePeople(gameId) ?? [];
  const pickedFirst = usePickedFirst(personIds);
  const [typed, setTyped] = useState('');
  const { saving, problem, run } = useSave();

  // Who is picked stays in sight, whatever is typed. The others are only offered when they fit.
  const matches = searchPeople(people, typed).filter(({ id }) => !personIds.includes(id));
  const offered = matches.slice(0, mostShown);
  const shown = pickedFirst(people).filter(
    (person) => personIds.includes(person.id) || offered.includes(person),
  );
  const isNew = Boolean(typed.trim()) && !findPerson(people, typed);

  // A name nobody has yet can be added right here, without leaving the note.
  const add = () =>
    run(async () => {
      const id = await journal.add(gameId, { ...blankPerson, name: typed });
      onChange([...personIds, id]);
      setTyped('');
    });

  return (
    <View style={{ gap: space.sm }}>
      <Field
        label="Who it's about"
        placeholder={people.length > 0 ? 'Find or add someone' : 'Spider Faces'}
        autoCapitalize="words"
        value={typed}
        onChangeText={setTyped}
      />
      <Problem text={problem} />
      {isNew && <Button label={`Add “${typed.trim()}”`} kind="quiet" small disabled={saving} onPress={add} />}
      {shown.length > 0 && (
        <Chips>
          {shown.map(({ id, name }) => {
            const selected = personIds.includes(id);
            return (
              <Chip
                key={id}
                role="checkbox"
                label={name}
                selected={selected}
                onPress={() => {
                  onChange(selected ? personIds.filter((other) => other !== id) : [...personIds, id]);
                  setTyped('');
                }}
              />
            );
          })}
        </Chips>
      )}
      {matches.length > mostShown && (
        <AppText variant="small">{`${matches.length - mostShown} more. Type to find them.`}</AppText>
      )}
    </View>
  );
}
