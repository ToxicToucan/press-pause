import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/check-row';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { openGame } from '@/components/game-card';
import { Panel } from '@/components/panel';
import { RecapLines } from '@/components/recap';
import { SessionGoals } from '@/components/session-goals';
import { Screen } from '@/components/screen';
import { openRecap } from '@/components/session-list';
import { sessionWords } from '@/components/session-words';
import { openTime } from '@/components/timer';
import { useUndo } from '@/components/undo';
import { describeDay } from '@/domain/dates';
import { sortEntries, type Entry } from '@/domain/entry';
import type { Game } from '@/domain/game';
import { buildRecap } from '@/domain/recap';
import { useDraft } from '@/state/drafts';
import { buzz } from '@/state/feel';
import {
  useEntries,
  useGame,
  useJournal,
  useLastGoals,
  usePlaces,
  usePlayTime,
  useSessions,
} from '@/state/journal-provider';

/** To-dos that are ticked, new ones, and what is still in the box. */
type Plan = { picked: string[]; added: string[]; typed: string };

const shownAtFirst = 4;
/** The to-dos have their own list below. */
const shownFromLastTime = ['lately', 'stopped', 'next', 'notes', 'doing'];

export default function StartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const places = usePlaces(id);
  const lastGoals = useLastGoals(id);
  const time = usePlayTime(id);
  const draft = useDraft<Plan>(`start/${id}`);
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });
  if (!time || !game || !sessions || !entries || !places || !lastGoals || draft.saved === undefined)
    return <Screen />;

  const { latest, sections } = buildRecap(sessions, entries, places);
  const lastTime = sections.filter((section) => shownFromLastTime.includes(section.id));
  // What is left of the last goals comes first.
  const goalIds = time.sitting?.goalIds ?? [];
  const todos = sortEntries(entries).todos.filter((todo) => !goalIds.includes(todo.id));
  const wasGoal = (todo: Entry) => lastGoals.includes(todo.id);
  return (
    <FormScreen
      title={game.title}
      onCancel={() => {
        void draft.clear();
        close();
      }}>
      <Panel label="Recap" note={latest ? describeDay(latest.playedAt) : undefined}>
        {lastTime.length > 0 ? (
          <RecapLines gameId={id} sections={lastTime} />
        ) : (
          <AppText tone="textMuted">
            Nothing written yet. When you end a session, you can leave a note for next time.
          </AppText>
        )}
        {sections.length > lastTime.length && (
          <Button label="See the full recap" kind="quiet" small onPress={() => openRecap(id)} />
        )}
      </Panel>
      {time.sitting && <SessionGoals entries={entries} ids={goalIds} />}
      <GoalPicker
        game={game}
        isOpen={Boolean(time.sitting)}
        todos={[...todos.filter(wasGoal), ...todos.filter((todo) => !wasGoal(todo))]}
        lastGoals={lastGoals}
        plan={draft.saved ?? { picked: [], added: [], typed: '' }}
        onDraft={draft.keep}
        onStarted={async () => {
          await draft.clear();
          close();
        }}
      />
    </FormScreen>
  );
}

type PickerProps = {
  game: Game;
  /** A session is open already, so this only adds goals to it. */
  isOpen: boolean;
  todos: Entry[];
  lastGoals: string[];
  plan: Plan;
  onDraft: (plan: Plan) => void;
  onStarted: () => Promise<void>;
};

function GoalPicker({ game, isOpen, todos, lastGoals, onDraft, onStarted, ...props }: PickerProps) {
  const { id: gameId, title } = game;
  const { games, playTime } = useJournal();
  const offer = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [plan, setPlan] = useState(props.plan);
  const [showAll, setShowAll] = useState(false);
  const { picked, added, typed } = plan;

  function change(part: Partial<Plan>) {
    const next = { ...plan, ...part };
    setPlan(next);
    clearProblem();
    onDraft(next);
  }

  const withTyped = typed.trim() ? [...added, typed.trim()] : added;
  const addTyped = () => change({ added: withTyped, typed: '' });
  const start = () =>
    run(async () => {
      if (isOpen) {
        await playTime.addGoals(gameId, { picked, added: withTyped });
        await onStarted();
        return;
      }
      const result = await playTime.start(gameId, { picked, added: withTyped });
      if (!result.started) {
        // Another game's timer was left on for hours. The goals stay here for afterwards.
        openTime(result.forgotten.gameId);
        return;
      }
      buzz('done');
      await onStarted();
      const { paused } = result;
      // A game that was put aside is being played again.
      if (game.playState === 'onHold') {
        try {
          await games.setStatus(gameId, { playState: 'playing' });
          offer(`${title}: Playing${paused ? `. Paused ${paused.title}` : ''}`, () =>
            games.setStatus(gameId, { playState: 'onHold' }),
          );
          return;
        } catch {
          // The session is on, and the status can still be changed by hand.
        }
      }
      if (paused) offer(`Paused ${paused.title}`, async () => openGame(paused.gameId), 'Open');
    });

  const shown = showAll
    ? todos
    : todos.filter(({ id }, index) => index < shownAtFirst || picked.includes(id));
  return (
    <>
      <Panel main label={isOpen ? 'Add goals' : 'Goals for this session'}>
        <AppText variant="small">
          Only if you like. They become to-dos, so what you don&apos;t finish is still there next time.
        </AppText>
        {(added.length > 0 || todos.length > 0) && (
          <View>
            {added.map((text, index) => (
              <CheckRow
                key={`${index}-${text}`}
                label={text}
                checked
                onPress={() => change({ added: added.filter((_, other) => other !== index) })}
              />
            ))}
            {shown.map(({ id, text }) => {
              const checked = picked.includes(id);
              return (
                <CheckRow
                  key={id}
                  label={text}
                  about={lastGoals.includes(id) ? 'From last session' : undefined}
                  checked={checked}
                  onPress={() =>
                    change({ picked: checked ? picked.filter((other) => other !== id) : [...picked, id] })
                  }
                />
              );
            })}
          </View>
        )}
        {shown.length < todos.length && (
          <Button
            label={`Show all ${todos.length} to-dos`}
            kind="quiet"
            small
            onPress={() => setShowAll(true)}
          />
        )}
        <Field
          label="New goal"
          placeholder="Find the second lantern"
          autoCorrect
          autoCapitalize="sentences"
          returnKeyType="done"
          submitBehavior="submit"
          value={typed}
          onChangeText={(text) => change({ typed: text })}
          onSubmitEditing={addTyped}
        />
        {typed.trim() !== '' && <Button label="Add another goal" kind="quiet" small onPress={addTyped} />}
      </Panel>
      <Problem text={problem} />
      <Button
        label={isOpen ? 'Save goals' : saving ? 'Starting' : sessionWords.start}
        disabled={saving || (isOpen && picked.length === 0 && withTyped.length === 0)}
        onPress={start}
      />
    </>
  );
}
