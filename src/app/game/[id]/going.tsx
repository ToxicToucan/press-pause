/** Update: what you did and where you're going, without a session. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { GoingField } from '@/components/session/going-field';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { describeWhen } from '@/components/session/session-list';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import type { Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { goingOf, isSameGoing, nowhere, type GoingDetails } from '@/domain/sessions/going';
import { didIn, latestSession } from '@/domain/sessions/recap';
import type { Session } from '@/domain/sessions/session';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGame, useGoings, useSessions } from '@/state/records';
import { useToday } from '@/state/today';

/** `going` is null until the player changes it. The id is made once, so nothing is added twice. */
type Draft = { id: string; did: string; going: GoingDetails | null };

/** Adds to what the player did and changes where they are going, at any time and without a session. */
export default function GoingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { sessions: journal } = useJournal();
  const game = useGame(id);
  const sessions = useSessions(id);
  const goings = useGoings(id);
  const entries = useEntries(id);
  const draft = useDraft<Draft>(`going/${id}`);
  if (!game || !sessions || !goings || !entries || draft.saved === undefined) return <Screen />;

  const going = goingOf(sessions, goings, entries);
  // One that is done was reached, so the question is open again.
  const now = going && !going.todo?.doneAt ? { text: going.text, todoId: going.todoId } : nowhere;
  const left = draft.saved ?? { id: journal.newId(), did: '', going: null };
  const isGone = left.going?.todoId && !entries.some(({ id: todo }) => todo === left.going?.todoId);
  return (
    <GoingForm
      {...{ game, entries, now, draft }}
      session={latestSession(sessions)}
      start={isGone ? { ...left, going: null } : left}
    />
  );
}

type Props = {
  game: Game;
  entries: Entry[];
  session: Session | null;
  /** Where they are going as the page opens. */
  now: GoingDetails;
  start: Draft;
  draft: ReturnType<typeof useDraft<Draft>>;
};

/** What was done and where to go next. Both can be left empty. */
function GoingForm({ game, session, start, draft, ...props }: Props) {
  const today = useToday();
  const { id: gameId, title } = game;
  const { sessions, goings } = useJournal();
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [typed, setTyped] = useState(start);
  // Saving changes this, and the page is still there for a moment.
  const [now] = useState(props.now);
  const next = typed.going ?? now;
  const close = () => leaveToGame(gameId);
  const cancel = useCancel(draft, close);

  function change(part: Partial<Draft>) {
    const changed = { ...typed, ...part };
    setTyped(changed);
    clearProblem();
    void draft.keep(changed);
  }

  const save = () =>
    run(async () => {
      const isNew = !isSameGoing(next, now);
      const isNowhere = isSameGoing(next, nowhere);
      // What was done is kept as a session. Without it, only the next step changes.
      if (typed.did.trim()) {
        // An entry says where it leads to. Only "nowhere" needs a line of its own.
        const cleared = isNew && isNowhere ? await goings.set(gameId, nowhere) : null;
        const { id } = await draft.save((key) =>
          sessions.add({
            id: typed.id,
            gameId,
            place: null,
            doing: null,
            accomplished: null,
            notes: typed.did,
            nextStep: isNew ? next.text : null,
            nextTodoId: isNew ? next.todoId : null,
            playedAt: new Date().toISOString(),
            minutes: null,
            draft: key,
          }),
        );
        offerUndo('Updated', async () => {
          await sessions.remove(id);
          if (cleared) await goings.takeBack(cleared);
        });
      } else if (isNew) {
        const id = await draft.save((key) => goings.set(gameId, next, key));
        offerUndo('Updated', () => goings.takeBack(id));
      } else {
        await draft.clear();
      }
      close();
    });

  const before = session && didIn(session);
  return (
    <FormScreen title={title} onCancel={cancel} save={{ problem, disabled: saving, onPress: save }}>
      <Panel label="What did you do?" note="If you like">
        {before ? <AppText variant="small">{`${describeWhen(session, today)}: ${before}`}</AppText> : null}
        <Field
          label={before ? 'Anything since then?' : 'In your own words'}
          placeholder="Found a door behind the falls"
          autoCorrect
          autoCapitalize="sentences"
          lines={2}
          value={typed.did}
          onChangeText={(did) => change({ did })}
        />
      </Panel>
      <Panel main label="Where are you going next?">
        <GoingField gameId={gameId} going={next} onChange={(going) => change({ going })} />
      </Panel>
      <Problem text={problem} />
      <Button label={saving ? 'Saving' : 'Save'} disabled={saving} onPress={save} />
    </FormScreen>
  );
}
