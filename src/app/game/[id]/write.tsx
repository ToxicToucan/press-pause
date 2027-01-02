/**
 * Writes a note or a to-do, or changes one. The form itself is entry-form.tsx, and this page says
 * what Save does.
 */

import { router, useLocalSearchParams } from 'expo-router';

import { leaveToGame } from '@/components/page/leave-page';
import { EntryForm } from '@/components/journal/entry-form';
import {
  newDraft,
  shapeDraft,
  toDraft,
  type EntryDraft,
  type FiledAs,
} from '@/components/journal/entry-draft';
import { HiddenGate } from '@/components/journal/spoilers';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import { openRead } from '@/components/journal/game-routes';
import { describeReached, shorten, type WriteParams } from '@/components/journal/entry-actions';
import { usePhotosToAdd } from '@/components/pictures/new-photos';
import { countSpots, inSpots, whatItIs } from '@/components/journal/may-help';
import type { Entry, EntryDetails } from '@/domain/journal/entry';
import { wholeGame } from '@/domain/pictures/photo';
import { isFindGroup } from '@/domain/journal/note-categories';
import { placePath } from '@/domain/world/place';
import { useDraft } from '@/state/drafts';
import { linkToPage, madeFromKey, pageOfGuide } from '@/components/guides/note-from-pdf';
import { fileCharacter, filePlace } from '@/components/journal/filing';
import { useJournal } from '@/state/journal-context';
import { useEntry, useGame, useLinks, usePeople, usePlaces, useRevealed } from '@/state/records';

/**
 * The page behind + Note and + To-do, and to change one. The form is `EntryForm`. This decides what it
 * starts with, which draft belongs to it, and what happens after Save.
 */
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
    guide,
    page,
    of,
    within,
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
  const links = useLinks(id);
  const offerUndo = useUndo();
  // A to-do made from a note never shares a draft with changing that note, which can be hidden.
  const from = sourceId && `new/from/${sourceId}`;
  // The key of the draft. It says everything that tells one form from another, or two would share a draft.
  const form = [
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
    guide && page && madeFromKey(guide, page),
  ]
    .filter(Boolean)
    .join('/');
  const draft = useDraft<Partial<EntryDraft>>(form);
  // A saved one keeps its photos by itself.
  const newPhotos = usePhotosToAdd(form);
  const close = () => leaveToGame(id);
  // Cancel drops the words and the photos. "Go back to it" brings both back.
  const cancel = useCancel(
    {
      drop: async () => {
        const back = (await Promise.all([draft.drop(), newPhotos.drop()])).filter((one) => one !== null);
        return back.length > 0 ? async () => void (await Promise.all(back.map((bring) => bring()))) : null;
      },
    },
    close,
  );

  if (
    !game ||
    !places ||
    !people ||
    !links ||
    entry === undefined ||
    source === undefined ||
    about === undefined ||
    draft.saved === undefined ||
    newPhotos.photos === undefined
  ) {
    return <Screen />;
  }

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="entry" record={saved} revealed={revealed} onCancel={close} />;
  }

  const photos = newPhotos.photos;
  const madeFrom = pageOfGuide(links, { guide, page, of, within });
  const shared = {
    about,
    gameId: id,
    gameTitle: game.title,
    onDraft: draft.keep,
    onCancel: cancel,
  };

  /** Says when this may be what an older note or a door was waiting for. It is saved by then. */
  async function suggest({ id: entryId, text, hidden }: Entry): Promise<boolean> {
    if (hidden.includes('text')) return false;
    const count = await countSpots(journal, id, [entryId]);
    if (count === 0) return false;
    offerUndo(
      `Saved. “${shorten(text)}” may help ${inSpots(count)}`,
      async () => openRead({ id, entry: entryId }),
      'Show',
    );
    return true;
  }

  // One that is saved already.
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
          // Only what it is called or what it is can make it fit something it didn't before.
          else if (whatItIs(entry) !== whatItIs(after)) await suggest(after);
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

  // A note can turn out to be a character or a place. Then it is filed there, and its photos go along.
  async function fileElsewhere(filedAs: FiledAs, { text, details, place: where, placeId }: EntryDetails) {
    const file = filedAs === 'character' ? fileCharacter : filePlace;
    const {
      id: made,
      message,
      undo,
      open,
    } = await file(journal, id, {
      name: text,
      about: details,
      place: where,
      placeId,
    });
    for (const photo of photos) {
      await journal.photos.add(
        id,
        { ...wholeGame, ...(filedAs === 'character' ? { personId: made } : { placeId: made }) },
        photo,
      );
    }
    const from = await linkToPage(journal, guide, madeFrom);
    if (from) {
      const owner = { personId: null, placeId: null, entryId: null };
      const filed = filedAs === 'character' ? { personId: made } : { placeId: made };
      await journal.links.add(id, from.link, { ...owner, ...filed }, false, from.place);
    }
    offerUndo(await newPhotos.tell(message), undo, { open });
  }

  // A note takes the kind of its category, which a draft remembers.
  // From here on it is a new one.
  const isTodo = Boolean(source) || kind === 'todo';
  return (
    <EntryForm
      {...shared}
      source={source}
      madeFrom={madeFrom?.words}
      newPhotos={newPhotos}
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
          const from = await linkToPage(journal, guide, madeFrom);
          // Trip of a note, stop 2 of 7: the page hands it to the journal. `draft.save` also takes out the
          // draft in the same save, so a note can't be there twice.
          const added = await draft.save((key) =>
            entries.add({ ...details, kind: savedKind, gameId: id, sourceId, photos, from }, key),
          );
          if (next === 'draw') {
            // The message about an album would lie over the sheet.
            await newPhotos.tell('');
            newPhotos.clear();
            return router.replace({ pathname: '/game/[id]/draw', params: { id, entry: added.id } });
          }
          const isTold = await suggest(added);
          const said = await newPhotos.tell('');
          if (said && !isTold) offerUndo(`Saved${said}`, () => entries.remove(added.id));
        }
        newPhotos.clear();
        if (next === 'close') close();
      }}
    />
  );
}
