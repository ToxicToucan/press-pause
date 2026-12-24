import { router, useLocalSearchParams } from 'expo-router';

import { HiddenGate } from '@/components/hidden';
import { Screen } from '@/components/screen';
import { SessionForm, toDraft, type SessionDraft } from '@/components/session-form';
import { SessionGoals } from '@/components/session-goals';
import { useUndo } from '@/components/undo';
import { nothingNew, toTimeFields } from '@/domain/session';
import { rememberQuestions, toQuestions } from '@/domain/session-questions';
import { useDraft } from '@/state/drafts';
import {
  useEntries,
  useGame,
  useJournal,
  usePlayTime,
  useRevealed,
  useSession,
  useSessionQuestions,
  useSittingMinutes,
  useTimed,
} from '@/state/journal-provider';

export default function StopScreen() {
  // `ended` comes from End session, and says whether that stopped the timer.
  const {
    id,
    session: sessionId,
    ended,
  } = useLocalSearchParams<{ id: string; session?: string; ended?: 'running' | 'paused' }>();
  const { sessions, playTime, settings } = useJournal();
  const remembered = useSessionQuestions();
  const game = useGame(id);
  const saved = useSession(sessionId ?? '');
  const revealed = useRevealed('session', saved);
  const { record: session } = revealed;
  const sitting = useSittingMinutes(id);
  const timed = useTimed();
  const goals = usePlayTime(id)?.sitting?.goalIds;
  const entries = useEntries(id);
  const draft = useDraft<SessionDraft>(['stop', id, sessionId].filter(Boolean).join('/'));
  const offerUndo = useUndo();
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!entries || remembered === undefined || timed === undefined) return <Screen />;
  if (!game || session === undefined || draft.saved === undefined || sitting === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <HiddenGate title={game.title} kind="session" record={saved} revealed={revealed} onCancel={close} />
    );
  }

  // Only End session takes the time. A note written any other way leaves the session open.
  const time = ended
    ? { ...toTimeFields(sitting), fromTimer: sitting !== null }
    : { ...toTimeFields(null), fromTimer: false };
  const { saved: typed } = draft;
  const kept = typed && (typed.fromTimer || !(typed.hours || typed.minutes)) ? { ...typed, ...time } : typed;
  const empty = (): SessionDraft => ({
    id: sessions.newId(),
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: null,
    playedAt: new Date().toISOString(),
    ...time,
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
        if (ended === 'running') offerUndo('Paused the session', () => playTime.start(id), 'Keep playing');
        close();
      }}
      onSkip={
        ended
          ? async () => {
              await playTime.end(id);
              await draft.clear();
              close();
            }
          : undefined
      }
      isUntimed={!timed && sitting === null}
      onKeepPlaying={
        ended
          ? async () => {
              await playTime.start(id);
              await draft.clear();
              close();
            }
          : undefined
      }
      questions={session ? [] : toQuestions(remembered, id)}
      goals={ended && goals?.length ? <SessionGoals entries={entries} ids={goals} /> : undefined}
      onSave={async (newId, details) => {
        await (session
          ? sessions.edit(session.id, details)
          : sessions.add({ ...details, id: newId, gameId: id, ends: Boolean(ended) }));
        if (!session && details.notes !== nothingNew) {
          // Only a convenience. The note itself is safe by now.
          await settings
            .set('sessionQuestions', rememberQuestions(remembered, id, details))
            .catch(() => undefined);
        }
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
