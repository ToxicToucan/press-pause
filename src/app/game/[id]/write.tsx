import { router, useLocalSearchParams } from 'expo-router';

import {
  EntryForm,
  newDraft,
  shapeDraft,
  toDraft,
  type EntryDraft,
  type FiledAs,
} from '@/components/entry-form';
import { HiddenGate } from '@/components/hidden';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { describeReached, type WriteParams } from '@/components/entries';
import type { EntryDetails } from '@/domain/entry';
import { ValidationError } from '@/domain/errors';
import { isFindGroup } from '@/domain/finds';
import { blankPerson, findPerson } from '@/domain/person';
import { placePath } from '@/domain/place';
import { useDraft } from '@/state/drafts';
import { useEntry, useGame, useJournal, usePeople, usePlaces, useRevealed } from '@/state/journal-provider';

export default function WriteScreen() {
  const params = useLocalSearchParams<WriteParams>();
  const { id, kind = 'note', entry: entryId, source: sourceId, person, place, shape, find, tab } = params;
  const journal = useJournal();
  const { entries } = journal;
  const game = useGame(id);
  const places = usePlaces(id);
  const people = usePeople(id);
  const saved = useEntry(entryId ?? '');
  const revealed = useRevealed('entry', saved);
  const { record: entry } = revealed;
  const source = useEntry(sourceId ?? '');
  const offerUndo = useUndo();
  const draft = useDraft<Partial<EntryDraft>>(
    ['write', id, entryId, sourceId, person, place, find, tab].filter(Boolean).join('/'),
  );
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (
    !game ||
    !places ||
    !people ||
    entry === undefined ||
    source === undefined ||
    draft.saved === undefined
  ) {
    return <Screen />;
  }

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="entry" record={saved} revealed={revealed} onCancel={close} />;
  }

  const shared = {
    gameId: id,
    gameTitle: game.title,
    onDraft: draft.keep,
    onCancel: () => {
      void draft.clear();
      close();
    },
  };

  if (entry) {
    return (
      <EntryForm
        {...shared}
        key={entry.id}
        entry={entry}
        draft={{ ...toDraft(entry), ...draft.saved }}
        onSave={async (_, details) => {
          const after = await entries.edit(entry.id, details);
          await draft.clear();
          const reached = describeReached(entry, after);
          if (reached) offerUndo(reached, () => entries.putBack(entry.id, entry));
          close();
        }}
        onDelete={async () => {
          await entries.remove(entry.id);
          await draft.clear();
          offerUndo('Deleted', () => entries.restore(entry.id));
          close();
        }}
        onMakeTodo={
          entry.kind === 'discovery'
            ? () => router.replace({ pathname: '/game/[id]/write', params: { id, source: entry.id } })
            : undefined
        }
      />
    );
  }

  // A to-do made from a discovery starts out about the same place and people.
  const start = {
    personIds: person ? [person] : (source?.personIds ?? []),
    placeId: place ?? source?.placeId ?? null,
    place: placePath(place ?? source?.placeId ?? null, places),
    ...(isFindGroup(find) && { discoveryType: find }),
    tabId: tab ?? null,
  };

  async function fileElsewhere(filedAs: FiledAs, { text, details, place: where, placeId }: EntryDetails) {
    if (filedAs === 'character') {
      const known = findPerson(people ?? [], text);
      if (known) throw new ValidationError(`${known.name} is already in Characters.`);
      const added = await journal.people.add(id, {
        ...blankPerson,
        name: text,
        description: details,
        place: where ?? undefined,
        placeId,
      });
      offerUndo(`Added ${text} to Characters`, () => journal.people.remove(added));
    } else {
      const added = await journal.places.add(id, { name: text, notes: details, parentId: placeId });
      offerUndo(`Added ${text} to Places`, () => journal.places.remove(added));
    }
  }

  return (
    <EntryForm
      {...shared}
      source={source}
      // An older build may have saved a draft with fewer parts.
      draft={shapeDraft({ ...newDraft(kind, start), ...draft.saved, kind: source ? 'todo' : kind }, shape)}
      onSave={async (savedKind, details, another, filedAs) => {
        if (filedAs) await fileElsewhere(filedAs, details);
        else await entries.add({ ...details, kind: savedKind, gameId: id, sourceId: source?.id });
        await draft.clear();
        if (!another) close();
      }}
    />
  );
}
