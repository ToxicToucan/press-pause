import { router, useLocalSearchParams } from 'expo-router';

import { EntryForm, newDraft, toDraft, type EntryDraft } from '@/components/entry-form';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { describeReached, type WriteParams } from '@/components/entries';
import { placePath } from '@/domain/place';
import { useDraft } from '@/state/drafts';
import { useEntry, useGame, useJournal, usePlaces } from '@/state/journal-provider';

export default function WriteScreen() {
  const params = useLocalSearchParams<WriteParams>();
  const { id, kind = 'note', entry: entryId, source: sourceId, person, place } = params;
  const { entries } = useJournal();
  const game = useGame(id);
  const places = usePlaces(id);
  const entry = useEntry(entryId ?? '');
  const source = useEntry(sourceId ?? '');
  const offerUndo = useUndo();
  const draft = useDraft<Partial<EntryDraft>>(
    ['write', id, entryId, sourceId, person, place].filter(Boolean).join('/'),
  );
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game || !places || entry === undefined || source === undefined || draft.saved === undefined) {
    return <Screen />;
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
  };
  return (
    <EntryForm
      {...shared}
      source={source}
      // An older build may have saved a draft with fewer parts.
      draft={{ ...newDraft(kind, start), ...draft.saved, kind: source ? 'todo' : kind }}
      onSave={async (savedKind, details, another) => {
        await entries.add({ ...details, kind: savedKind, gameId: id, sourceId: source?.id });
        await draft.clear();
        if (!another) close();
      }}
    />
  );
}
