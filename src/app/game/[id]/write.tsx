/**
 * Writes a note or a to-do, or changes one. The form itself is entry-form.tsx, and this page says
 * what Save does.
 */

import { router, useLocalSearchParams } from 'expo-router';

import { EntryForm } from '@/components/journal/entry-form';
import {
  newDraft,
  shapeDraft,
  toDraft,
  type EntryDraft,
  type FiledAs,
} from '@/components/journal/entry-draft';
import { HiddenGate } from '@/components/journal/hidden';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import { openRead } from '@/components/journal/world-links';
import { describeReached, shorten, type WriteParams } from '@/components/journal/entry-actions';
import type { Entry, EntryDetails } from '@/domain/journal/entry';
import { isFindGroup } from '@/domain/journal/finds';
import { placePath } from '@/domain/world/place';
import { triesFor } from '@/domain/journal/try-here';
import { useDraft } from '@/state/drafts';
import { fileCharacter, filePlace } from '@/components/journal/filing';
import { useJournal } from '@/state/journal-context';
import { useEntry, useGame, usePeople, usePlaces, useRevealed } from '@/state/records';

export default function WriteScreen() {
  const params = useLocalSearchParams<WriteParams>();
  const {
    id,
    kind = 'note',
    entry: entryId,
    source: sourceId,
    about: aboutId,
    person,
    place,
    shape,
    find,
    tab,
  } = params;
  const journal = useJournal();
  const { entries } = journal;
  const game = useGame(id);
  const places = usePlaces(id);
  const people = usePeople(id);
  const saved = useEntry(entryId ?? '');
  const revealed = useRevealed('entry', saved);
  const { record: entry } = revealed;
  const source = useEntry(sourceId ?? '');
  // What a note is about stays with it when the note is changed.
  const about = useEntry((entryId ? saved?.kind !== 'todo' && saved?.sourceId : aboutId) || '');
  const offerUndo = useUndo();
  // A to-do made from a note never shares a draft with changing that note, which can be hidden.
  const from = sourceId && `new/from/${sourceId}`;
  const draft = useDraft<Partial<EntryDraft>>(
    [
      'write',
      id,
      kind === 'todo' ? kind : null,
      entryId,
      from,
      aboutId && `about/${aboutId}`,
      person,
      place,
      find,
      tab,
    ]
      .filter(Boolean)
      .join('/'),
  );
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });
  const cancel = useCancel(draft, close);

  if (
    !game ||
    !places ||
    !people ||
    entry === undefined ||
    source === undefined ||
    about === undefined ||
    draft.saved === undefined
  ) {
    return <Screen />;
  }

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="entry" record={saved} revealed={revealed} onCancel={close} />;
  }

  const shared = {
    about,
    gameId: id,
    gameTitle: game.title,
    onDraft: draft.keep,
    onCancel: cancel,
  };

  if (entry) {
    return (
      <EntryForm
        {...shared}
        key={entry.id}
        entry={entry}
        draft={{ ...toDraft(entry), ...draft.saved }}
        onSave={async (savedKind, details) => {
          const after = await draft.save((key) =>
            entries.edit(entry.id, { ...details, kind: savedKind }, key),
          );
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
          entry.kind !== 'todo'
            ? () => router.replace({ pathname: '/game/[id]/write', params: { id, source: entry.id } })
            : undefined
        }
      />
    );
  }

  // What is made from something, or about it, starts out about the same place and people.
  const start = {
    personIds: person ? [person] : ((source ?? about)?.personIds ?? []),
    placeId: place ?? (source ?? about)?.placeId ?? null,
    place: placePath(place ?? (source ?? about)?.placeId ?? null, places),
    ...(isFindGroup(find) && { discoveryType: find }),
    tabId: tab ?? null,
  };

  async function fileElsewhere(filedAs: FiledAs, { text, details, place: where, placeId }: EntryDetails) {
    const file = filedAs === 'character' ? fileCharacter : filePlace;
    const { message, undo, open } = await file(journal, id, {
      name: text,
      about: details,
      place: where,
      placeId,
    });
    offerUndo(message, undo, { open });
  }

  /** Says when something new may be what an older note or a door was waiting for. It is saved by then. */
  async function suggest(added: Entry) {
    if (added.kind !== 'discovery') return;
    try {
      const [all, maps] = await Promise.all([entries.list(id), journal.maps.list(id)]);
      const { doors, notes } = triesFor(added, all, maps);
      const count = doors.length + notes.length;
      if (count === 0) return;
      offerUndo(
        `Saved. “${shorten(added.text)}” may help in ${count} ${count === 1 ? 'spot' : 'spots'} you wrote down`,
        async () => openRead({ id, entry: added.id }),
        'Show',
      );
    } catch {
      // The note's own page says the same.
    }
  }

  // A note takes the kind of its category, which a draft remembers.
  const isTodo = Boolean(source) || kind === 'todo';
  return (
    <EntryForm
      {...shared}
      source={source}
      // An older build may have saved a draft with fewer parts.
      draft={shapeDraft(
        {
          ...newDraft(kind, start),
          ...draft.saved,
          kind: isTodo ? 'todo' : (draft.saved?.kind ?? kind),
        },
        shape,
      )}
      onDraw={() => {
        const [who] = start.personIds;
        router.replace({
          pathname: '/game/[id]/draw',
          params: { id, person: who, place: start.placeId ?? undefined, tab },
        });
      }}
      onSave={async (savedKind, details, next, filedAs) => {
        if (filedAs) {
          await fileElsewhere(filedAs, details);
          await draft.clear();
        } else {
          const sourceId = (source ?? about)?.id;
          // Trip of a note, stop 2 of 7: the page hands it to the journal. `draft.save` also takes out the
          // draft in the same save, so a note can't be there twice.
          const added = await draft.save((key) =>
            entries.add({ ...details, kind: savedKind, gameId: id, sourceId }, key),
          );
          if (next === 'draw') {
            return router.replace({ pathname: '/game/[id]/draw', params: { id, entry: added.id } });
          }
          await suggest(added);
        }
        if (next === 'close') close();
      }}
    />
  );
}
