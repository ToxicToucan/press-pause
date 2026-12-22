import { router, useLocalSearchParams } from 'expo-router';

import { EntryForm, type EntryDraft } from '@/components/entry-form';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { blankEntry, type EntryKind } from '@/domain/entry';
import { useDraft } from '@/state/drafts';
import { useEntry, useGame, useJournal } from '@/state/journal-provider';

type Params = { id: string; kind?: EntryKind; entry?: string; source?: string };

export default function WriteScreen() {
  const { id, kind = 'note', entry: entryId, source: sourceId } = useLocalSearchParams<Params>();
  const { entries } = useJournal();
  const game = useGame(id);
  const entry = useEntry(entryId ?? '');
  const source = useEntry(sourceId ?? '');
  const offerUndo = useUndo();
  const draft = useDraft<EntryDraft>(['write', id, entryId, sourceId].filter(Boolean).join('/'));
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game || entry === undefined || source === undefined || draft.saved === undefined) {
    return <Screen />;
  }

  const cancel = () => {
    void draft.clear();
    close();
  };

  if (entry) {
    return (
      <EntryForm
        key={entry.id}
        gameTitle={game.title}
        entry={entry}
        draft={draft.saved ?? undefined}
        onDraft={draft.keep}
        onCancel={cancel}
        onSave={async (details) => {
          await entries.edit(entry.id, details);
          await draft.clear();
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

  return (
    <EntryForm
      gameTitle={game.title}
      source={source}
      draft={{ ...(draft.saved ?? blankEntry), kind: source ? 'todo' : kind }}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (written, another) => {
        await entries.add({ ...written, gameId: id, sourceId: source?.id });
        await draft.clear();
        if (!another) close();
      }}
    />
  );
}
