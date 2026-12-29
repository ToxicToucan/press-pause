/** Picks goals. */

import { router, useLocalSearchParams } from 'expo-router';

import { FormScreen } from '@/components/page/form-screen';
import { GoalsForm, type GoalPlan } from '@/components/session/goals-form';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { goingOf } from '@/domain/sessions/going';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGame, useGoings, useSessions } from '@/state/records';

/** What the player wants to do next in a game: picked from its to-dos, or written here. */
export default function GoalsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { entries: journal } = useJournal();
  const game = useGame(id);
  const entries = useEntries(id);
  const sessions = useSessions(id);
  const goings = useGoings(id);
  const draft = useDraft<GoalPlan>(`goals/${id}`);
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });
  const cancel = useCancel(draft, close);
  if (!game || !entries || !sessions || !goings || draft.saved === undefined) return <Screen />;
  return (
    <GoalsForm
      label="Goals"
      about="Every goal is a to-do. It stays a goal until you finish it or untick it here."
      entries={entries}
      goingTo={goingOf(sessions, goings, entries)?.todoId ?? null}
      saved={draft.saved}
      onDraft={draft.keep}
      button="Save goals"
      onSave={async (goals) => {
        await draft.save((key) => journal.setGoals(id, goals, key));
        close();
      }}>
      {(goals, button) => (
        <FormScreen
          title={game.title}
          onCancel={cancel}>
          {goals}
          {button}
        </FormScreen>
      )}
    </GoalsForm>
  );
}
