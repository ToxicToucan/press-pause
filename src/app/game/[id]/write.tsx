import { router, useLocalSearchParams } from 'expo-router';

import { EntryForm, type EntryDraft } from '@/components/entry-form';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { blankEntry, type EntryKind } from '@/domain/entry';
import { useEntry, useGame, useJournal } from '@/state/journal-provider';

/**
 * Text left behind when the page is swiped away, by game. It comes back the next
 * time the page opens. Cancel throws it away.
 */
const drafts = new Map<string, EntryDraft>();

type Params = { id: string; kind?: EntryKind; entry?: string; source?: string };

export default function WriteScreen() {
  const { id, kind = 'note', entry: entryId, source: sourceId } = useLocalSearchParams<Params>();
  const { entries } = useJournal();
  const game = useGame(id);
  const entry = useEntry(entryId ?? '');
  const source = useEntry(sourceId ?? '');
  const offerUndo = useUndo();
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game || entry === undefined || source === undefined) return <Screen />;

  if (entry) {
    return (
      <EntryForm
        key={entry.id}
        gameTitle={game.title}
        entry={entry}
        onCancel={close}
        onSave={async (details) => {
          await entries.edit(entry.id, details);
          close();
        }}
        onDelete={async () => {
          await entries.remove(entry.id);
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

  const draftKey = [id, sourceId].join();
  const kept = drafts.get(draftKey);
  return (
    <EntryForm
      key={draftKey}
      gameTitle={game.title}
      source={source}
      draft={{ ...(kept ?? blankEntry), kind: source ? 'todo' : kind }}
      onDraft={(draft) => drafts.set(draftKey, draft)}
      onCancel={() => {
        drafts.delete(draftKey);
        close();
      }}
      onSave={async (draft, another) => {
        await entries.add({ ...draft, gameId: id, sourceId: source?.id });
        drafts.delete(draftKey);
        if (!another) close();
      }}
    />
  );
}
