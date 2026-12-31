/** The end of a session, or changing an earlier one. */

import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { leaveToGame } from '@/components/page/leave-page';
import { HiddenGate } from '@/components/journal/spoilers';
import { MarkSpot } from '@/components/maps/maps-box';
import { Screen } from '@/components/page/screen';
import { SessionForm, toDraft, type SessionDraft } from '@/components/session/session-form';
import { SessionGoals } from '@/components/session/session-goals';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import { goingOf, wordsOfGoing } from '@/domain/sessions/going';
import { nothingNew, toTimeFields } from '@/domain/sessions/session';
import { happenedSince } from '@/domain/sessions/this-session';
import { rememberQuestions, toQuestions } from '@/domain/sessions/session-questions';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useSessionQuestions, useTimed } from '@/state/preferences';
import {
  useEntries,
  useGame,
  useGoings,
  usePlayTime,
  useRevealed,
  useSession,
  useSessions,
  useSittingMinutes,
} from '@/state/records';

/** Whether a draft from last time was saved after all. Undefined while looking. */
function useRecognized(draft: SessionDraft | null | undefined) {
  const { sessions } = useJournal();
  const [found, setFound] = useState<{ draft: SessionDraft; is: 'unsaved' | 'saved' | 'changed' }>();
  useEffect(() => {
    if (!draft) return;
    let stopped = false;
    sessions
      .recognize(draft.id, draft)
      // Saving looks again.
      .catch(() => 'unsaved' as const)
      .then((is) => {
        if (!stopped) setFound({ draft, is });
      });
    return () => {
      stopped = true;
    };
  }, [sessions, draft]);
  if (!draft) return draft === null ? 'unsaved' : undefined;
  return found?.draft === draft ? found.is : undefined;
}

/**
 * The page after a session, to write where the player stopped. It also changes one that was saved. Most of
 * it works out what to start with: a draft, the time of the timer, or an empty form.
 */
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
  const started = usePlayTime(id)?.sitting?.startedAt;
  const entries = useEntries(id);
  const all = useSessions(id);
  const goings = useGoings(id);
  const draft = useDraft<SessionDraft>(['stop', id, sessionId].filter(Boolean).join('/'));
  // One that edits a saved note has that note's id on purpose.
  // Says whether the draft was saved after all, such as when the app was closed right then.
  const recognized = useRecognized(sessionId ? null : draft.saved);
  const offerUndo = useUndo();
  const close = () => leaveToGame(id);
  const cancel = useCancel(draft, close);

  if (!entries || !all || !goings || remembered === undefined || timed === undefined) return <Screen />;
  if (!game || session === undefined || draft.saved === undefined || sitting === undefined) return <Screen />;
  if (!recognized) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <HiddenGate title={game.title} kind="session" record={saved} revealed={revealed} onCancel={close} />
    );
  }

  // Only End session takes the time. A note written any other way leaves the session open.
  const time = ended
    ? { ...toTimeFields(sitting), fromTimer: sitting !== null }
    : { ...toTimeFields(null), fromTimer: false };
  const newOne = () => ({ id: sessions.newId(), playedAt: new Date().toISOString() });
  // Words that are in the journal already would hide what the player wants to write now.
  const left = recognized === 'saved' ? null : draft.saved;
  // Its time went with the note that was saved.
  const typed = left && recognized === 'changed' ? { ...left, ...newOne(), ...time } : left;
  const kept = typed && (typed.fromTimer || !(typed.hours || typed.minutes)) ? { ...typed, ...time } : typed;
  const empty = (): SessionDraft => ({
    ...newOne(),
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: null,
    ...time,
  });
  const going = goingOf(all, goings, entries);
  return (
    <SessionForm
      gameId={id}
      gameTitle={game.title}
      session={session}
      draft={kept ?? (session ? toDraft(session) : empty())}
      onDraft={draft.keep}
      onCancel={() => {
        // The session has a message of its own then.
        if (ended !== 'running') return cancel();
        void draft.clear();
        offerUndo('Paused the session', () => playTime.start(id), 'Keep playing');
        close();
      }}
      onSkip={
        ended
          ? async () => {
              await draft.save((key) => playTime.end(id, key));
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
      now={session || !going || going.todo?.doneAt ? undefined : wordsOfGoing(going)}
      questions={session ? [] : toQuestions(remembered, id)}
      goals={
        ended ? (
          <>
            <SessionGoals entries={entries} started={started} />
            <MarkSpot gameId={id} />
          </>
        ) : undefined
      }
      happened={ended && started ? happenedSince(entries, started) : undefined}
      onSave={async (newId, details) => {
        await draft.save((key) =>
          session
            ? sessions.edit(session.id, details, key)
            : sessions.add({ ...details, id: newId, gameId: id, ends: Boolean(ended), draft: key }),
        );
        if (!session && details.notes !== nothingNew) {
          // Only a convenience. The note itself is safe by now.
          await settings
            .set('sessionQuestions', rememberQuestions(remembered, id, details))
            .catch(() => undefined);
        }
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
