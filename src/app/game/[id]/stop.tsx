import { router, useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/screen';
import { SessionForm, toDraft, type SessionDraft } from '@/components/session-form';
import { useUndo } from '@/components/undo';
import { useDraft } from '@/state/drafts';
import { useGame, useJournal, useSession } from '@/state/journal-provider';

export default function StopScreen() {
  const { id, session: sessionId } = useLocalSearchParams<{ id: string; session?: string }>();
  const { sessions } = useJournal();
  const game = useGame(id);
  const session = useSession(sessionId ?? '');
  const draft = useDraft<SessionDraft>(['stop', id, sessionId].filter(Boolean).join('/'));
  const offerUndo = useUndo();
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game || session === undefined || draft.saved === undefined) return <Screen />;

  const empty = (): SessionDraft => ({
    id: sessions.newId(),
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: null,
    playedAt: new Date().toISOString(),
    hours: '',
    minutes: '',
  });
  return (
    <SessionForm
      gameId={id}
      gameTitle={game.title}
      isNew={!session}
      draft={draft.saved ?? (session ? toDraft(session) : empty())}
      onDraft={draft.keep}
      onCancel={() => {
        void draft.clear();
        close();
      }}
      onSave={async (newId, details) => {
        await (session
          ? sessions.edit(session.id, details)
          : sessions.add({ ...details, id: newId, gameId: id }));
        await draft.clear();
        close();
      }}
      onDelete={
        session
          ? async () => {
              await sessions.remove(session.id);
              await draft.clear();
              offerUndo('Deleted', () => sessions.restore(session.id));
              close();
            }
          : undefined
      }
    />
  );
}
