/** The form for a place. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { Button } from '@/components/ui/button';
import { Choices } from '@/components/ui/choices';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { HiddenGate } from '@/components/journal/spoilers';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { openPlaces } from '@/components/journal/game-routes';
import type { PageRef } from '@/domain/writing/notepad';
import { isInside, placePath, placeTree, type PlaceDetails } from '@/domain/world/place';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, usePlaces, useRevealed } from '@/state/records';

/** The form for a place, new or saved. A place can be inside another one. */
export default function PlaceFormScreen() {
  const params = useLocalSearchParams<{ id: string; place?: string; parent?: string }>();
  const { id, place: placeId, parent } = params;
  const { places: journal } = useJournal();
  const game = useGame(id);
  const places = usePlaces(id);
  const saved = places?.find((item) => item.id === placeId);
  const revealed = useRevealed('place', saved);
  const { record: place } = revealed;
  // Changing a place and adding one inside it are both about the same place, and never share a draft.
  // A draft from before they were apart stays with the change, which asks first if something is hidden.
  const draft = useDraft<PlaceDetails>(
    ['place', id, placeId ?? (parent && `new/inside/${parent}`)].filter(Boolean).join('/'),
  );
  const close = () => leavePage(() => openPlaces(id));
  const cancel = useCancel(draft, close);
  if (!game || !places || draft.saved === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="place" record={saved} revealed={revealed} onCancel={close} />;
  }
  if (saved && !place) return <Screen />;
  const start: PlaceDetails = place
    ? { name: place.name, aliases: place.aliases, parentId: place.parentId, notes: place.notes }
    : { name: '', parentId: parent ?? null, notes: null };
  // A place can't go inside itself or anything it holds.
  const parents = placeTree(places)
    .filter((item) => !place || !isInside(item.place.id, place.id, places))
    .map((item) => [item.place.id, placePath(item.place.id, places) ?? ''] as const);
  return (
    <PlaceForm
      heading={game.title}
      page={place ? { kind: 'place', id: place.id } : undefined}
      isNew={!place}
      start={{ ...start, ...draft.saved }}
      parents={Object.fromEntries(parents)}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (details) => {
        await (place ? journal.edit(id, place.id, details) : journal.add(id, details));
        await draft.clear();
        close();
      }}
    />
  );
}

type Props = {
  heading: string;
  /** Its page in Notepad mode, once it is saved. */
  page?: PageRef;
  isNew: boolean;
  start: PlaceDetails;
  parents: Record<string, string>;
  onDraft: (details: PlaceDetails) => void;
  onCancel: () => void;
  onSave: (details: PlaceDetails) => Promise<void>;
};

/** The form itself. */
function PlaceForm({ heading, page, isNew, start, parents, onDraft, onCancel, onSave }: Props) {
  const [details, setDetails] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<PlaceDetails>) {
    const next = { ...details, ...part };
    setDetails(next);
    clearProblem();
    onDraft(next);
  }
  return (
    <FormScreen
      title={heading}
      onCancel={onCancel}
      save={{
        problem,
        disabled: saving,
        why: !details.name.trim() && 'Give the place a name first.',
        onPress: () => run(() => onSave(details)),
      }}>
      <Panel main label={isNew ? 'New place' : 'Place'}>
        <Field
          label="Name"
          placeholder="East Hall"
          autoCapitalize="words"
          value={details.name}
          onChangeText={(name) => change({ name })}
        />
        {Object.keys(parents).length > 0 && (
          <Choices
            label="Inside"
            none="Nothing"
            options={parents}
            value={details.parentId}
            onChange={(parentId) => change({ parentId })}
          />
        )}
        <Field
          label="Other names, one per line"
          placeholder="What a guide or another language calls it"
          autoCapitalize="words"
          lines={2}
          value={(details.aliases ?? []).join('\n')}
          onChangeText={(aliases) => change({ aliases: aliases.split('\n') })}
        />
        <Field
          label="Notes"
          autoCorrect
          autoCapitalize="sentences"
          lines={4}
          fills
          page={page}
          value={details.notes ?? ''}
          onChangeText={(notes) => change({ notes })}
        />
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          why={!details.name.trim() && 'Give the place a name first.'}
          onPress={() => run(() => onSave(details))}
        />
      </Panel>
    </FormScreen>
  );
}
