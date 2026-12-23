import { router, useLocalSearchParams } from 'expo-router';

import { HiddenGate } from '@/components/hidden';
import { Screen } from '@/components/screen';
import { SessionForm, toDraft, type SessionDraft } from '@/components/session-form';
import { useUndo } from '@/components/undo';
import { describeDay } from '@/domain/dates';
import { toTimeFields } from '@/domain/session';
import { useDraft } from '@/state/drafts';
import { useGame, useJournal, useRevealed, useSession, useSittingMinutes } from '@/state/journal-provider';

const isToday = (instant: string) => describeDay(instant) === 'Today';

export default function StopScreen() {
  // `ended` comes from End session, and says whether that stopped the timer.
  const {
    id,
    session: sessionId,
    ended,
  } = useLocalSearchParams<{ id: string; session?: string; ended?: 'running' | 'paused' }>();
  const { sessions, playTime } = useJournal();
  const game = useGame(id);
  const saved = useSession(sessionId ?? '');
  const revealed = useRevealed('session', saved);
  const { record: session } = revealed;
  const sitting = useSittingMinutes(id);
  const draft = useDraft<SessionDraft>(['stop', id, sessionId].filter(Boolean).join('/'));
  const offerUndo = useUndo();
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game || session === undefined || draft.saved === undefined || sitting === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <HiddenGate title={game.title} kind="session" record={saved} revealed={revealed} onCancel={close} />
    );
  }

  // Opened any other way, the timer keeps going while this page is half written.
  const timed = { ...toTimeFields(sitting), fromTimer: sitting !== null };
  const kept = draft.saved?.fromTimer ? { ...draft.saved, ...timed } : draft.saved;
  const empty = (): SessionDraft => ({
    id: sessions.newId(),
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: null,
    playedAt: new Date().toISOString(),
    ...timed,
  });
  return (
    <SessionForm
      gameId={id}
      gameTitle={game.title}
      session={session}
      draft={kept ?? (session ? toDraft(session) : empty())}
      onDraft={draft.keep}
      onCancel={() => {
        void draft.clear();
        if (ended === 'running') offerUndo('Paused the timer', () => playTime.start(id), 'Keep playing');
        close();
      }}
      onSkip={ended ? close : undefined}
      onSave={async (newId, details) => {
        await (session
          ? sessions.edit(session.id, details)
          : sessions.add({ ...details, id: newId, gameId: id, timed: isToday(details.playedAt) }));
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
