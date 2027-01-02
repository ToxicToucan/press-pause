/** The form for a character or a group. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, SaveBelow, useSave } from '@/components/page/form-screen';
import { HiddenGate } from '@/components/journal/spoilers';
import { Panel } from '@/components/page/panel';
import { PlaceField } from '@/components/journal/place-field';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { openPeople } from '@/components/journal/game-routes';
import {
  blankPerson,
  personKinds,
  type Person,
  type PersonDetails,
  type PersonKind,
} from '@/domain/world/person';
import { placePath } from '@/domain/world/place';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, usePeople, usePlaces, useRevealed } from '@/state/records';

/** Other names are one line each while typing. */
type PersonDraft = Omit<PersonDetails, 'aliases'> & { aliases: string; place: string | null };

/** The form for a character or a group, new or saved. */
export default function PersonFormScreen() {
  const { id, person: personId } = useLocalSearchParams<{ id: string; person?: string }>();
  const { people: journal } = useJournal();
  const game = useGame(id);
  const people = usePeople(id);
  const places = usePlaces(id);
  const saved = people?.find((item) => item.id === personId);
  const revealed = useRevealed('person', saved);
  const { record: person } = revealed;
  const draft = useDraft<PersonDraft>(['person', id, personId].filter(Boolean).join('/'));
  const close = () => leavePage(() => openPeople(id));
  const cancel = useCancel(draft, close);
  if (!game || !people || !places || draft.saved === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <HiddenGate title={game.title} kind="person" record={saved} revealed={revealed} onCancel={close} />
    );
  }
  if (saved && !person) return <Screen />;
  const { aliases, ...details } = person ?? blankPerson;
  const start = { ...details, aliases: aliases.join('\n'), place: placePath(details.placeId, places) };
  return (
    <PersonForm
      gameId={id}
      heading={game.title}
      isNew={!person}
      start={{ ...start, ...draft.saved }}
      groups={people.filter(({ kind, id: groupId }) => kind === 'group' && groupId !== personId)}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (written) => {
        const input = { ...written, aliases: written.aliases.split('\n') };
        await (person ? journal.edit(id, person.id, input) : journal.add(id, input));
        await draft.clear();
        close();
      }}
    />
  );
}

type Props = {
  gameId: string;
  heading: string;
  isNew: boolean;
  start: PersonDraft;
  groups: Person[];
  onDraft: (draft: PersonDraft) => void;
  onCancel: () => void;
  onSave: (draft: PersonDraft) => Promise<void>;
};

type TextPart = 'officialName' | 'description' | 'affiliation' | 'status' | 'firstMet' | 'lastSeen' | 'notes';

/** The form itself. A new one only asks for the name, and the rest is one tap further in. */
function PersonForm({ gameId, heading, isNew, start, groups, onDraft, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(start);
  const [showMore, setShowMore] = useState(!isNew);
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<PersonDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  // The boxes for words are all alike, so they are made here.
  const text = (name: TextPart, label: string, placeholder: string, lines?: number) => (
    <Field
      label={label}
      placeholder={placeholder}
      autoCorrect
      autoCapitalize="sentences"
      lines={lines}
      value={draft[name] ?? ''}
      onChangeText={(value) => change({ [name]: value })}
    />
  );

  return (
    <FormScreen
      title={heading}
      onCancel={onCancel}
      save={{
        problem,
        disabled: saving,
        why: !draft.name.trim() && 'Give the character a name first.',
        onPress: () => run(() => onSave(draft)),
      }}>
      <Panel main label={isNew ? 'New character' : personKinds[draft.kind]}>
        <Chips accessibilityRole="radiogroup">
          {(Object.keys(personKinds) as PersonKind[]).map((kind) => (
            <Chip
              key={kind}
              role="radio"
              label={personKinds[kind]}
              selected={draft.kind === kind}
              onPress={() => change({ kind })}
            />
          ))}
        </Chips>
        <Field
          label="What you call them"
          placeholder="Spider Faces"
          autoCapitalize="words"
          value={draft.name}
          onChangeText={(name) => change({ name })}
        />
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          why={!draft.name.trim() && 'Give the character a name first.'}
          onPress={() => run(() => onSave(draft))}
        />
      </Panel>

      {showMore ? (
        <Panel label="Details">
          {text('officialName', 'Real name, once you know it', '')}
          <Field
            label="Other names, one per line"
            autoCapitalize="words"
            lines={2}
            value={draft.aliases}
            onChangeText={(aliases) => change({ aliases })}
          />
          <PlaceField
            gameId={gameId}
            label="Where to find them"
            place={draft.place}
            placeId={draft.placeId}
            onChange={(value) => change(value)}
          />
          {text('status', 'Status', 'Friendly, missing, wants revenge')}
          {text('affiliation', 'Side', 'Royal guard')}
          {draft.kind === 'person' && groups.length > 0 && (
            <Chips>
              {groups.map((group) => {
                const isIn = draft.groupIds.includes(group.id);
                return (
                  <Chip
                    key={group.id}
                    role="checkbox"
                    label={`In ${group.name}`}
                    selected={isIn}
                    onPress={() =>
                      change({
                        groupIds: isIn
                          ? draft.groupIds.filter((other) => other !== group.id)
                          : [...draft.groupIds, group.id],
                      })
                    }
                  />
                );
              })}
            </Chips>
          )}
          {text('description', 'What they look like, or how to spot them', '', 3)}
          {text('firstMet', 'First met', 'By the well, at night')}
          {text('lastSeen', 'Last seen', '')}
          {text('notes', 'Notes', '', 4)}
          <SaveBelow
            problem={problem}
            disabled={saving}
            why={!draft.name.trim() && 'Give the character a name first.'}
            onPress={() => run(() => onSave(draft))}
          />
        </Panel>
      ) : (
        <Button label="Add names, place and more" kind="quiet" onPress={() => setShowMore(true)} />
      )}
    </FormScreen>
  );
}
