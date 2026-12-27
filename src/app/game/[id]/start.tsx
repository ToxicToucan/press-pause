import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BoxPage } from '@/components/box-page';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/check-row';
import { ComeBackTo, comeBackTo } from '@/components/come-back-to';
import { ControlsBox } from '@/components/controls-box';
import { Field } from '@/components/field';
import { FormScreen, FormTop, Problem, useSave } from '@/components/form-screen';
import { openGame } from '@/components/game-card';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Thumbnail } from '@/components/photo-list';
import { ListenButton } from '@/components/read-aloud';
import { RecapLines } from '@/components/recap';
import { SessionGoals } from '@/components/session-goals';
import { Screen } from '@/components/screen';
import { openListen, openRecap, SessionRows } from '@/components/session-list';
import { sessionWords } from '@/components/session-words';
import { openTime } from '@/components/timer';
import { useUndo } from '@/components/undo';
import { useMore } from '@/components/use-more';
import { openPerson } from '@/components/world-links';
import { describeBreak, describeDay } from '@/domain/dates';
import { canSolve } from '@/domain/finds';
import { goingLabel } from '@/domain/going';
import { shutDoors } from '@/domain/map-words';
import { sortEntries, type Entry } from '@/domain/entry';
import type { Game } from '@/domain/game';
import type { Person } from '@/domain/person';
import { buildRecap, didSections, type Recap } from '@/domain/recap';
import { describePlayTime, type Session } from '@/domain/session';
import { useDraft } from '@/state/drafts';
import { buzz } from '@/state/feel';
import {
  useControls,
  useEntries,
  useGame,
  useGoings,
  useJournal,
  useLastGoals,
  useMaps,
  usePeople,
  usePlaces,
  usePlayTime,
  useSessions,
} from '@/state/journal-provider';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { maxReadingWidth, useScreenInsets } from '@/theme/layout';

/** To-dos that are ticked, new ones, and what is still in the box. */
type Plan = { picked: string[]; added: string[]; typed: string };

const shownAtFirst = 4;
/** The to-dos have their own list below. */
const shownFromLastTime: readonly string[] = [...didSections, 'next', 'latest'];

export default function StartScreen() {
  const { id, back } = useLocalSearchParams<{ id: string; back?: string }>();
  const game = useGame(id);
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const places = usePlaces(id);
  const goings = useGoings(id);
  const lastGoals = useLastGoals(id);
  const time = usePlayTime(id);
  const people = usePeople(id);
  const draft = useDraft<Plan>(`start/${id}`);
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });
  if (
    !time ||
    !game ||
    !sessions ||
    !entries ||
    !places ||
    !goings ||
    !people ||
    !lastGoals ||
    draft.saved === undefined
  )
    return <Screen />;

  const { session, latest, going, sections } = buildRecap(sessions, entries, places, goings);
  const lastTime = sections.filter((section) => shownFromLastTime.includes(section.id));
  // Where they were going comes first, and then what is left of the last goals.
  const goalIds = time.sitting?.goalIds ?? [];
  const todos = sortEntries(entries).todos.filter((todo) => !goalIds.includes(todo.id));
  const isNext = ({ id: todo }: Entry) => todo === going?.todoId;
  const wasGoal = (todo: Entry) => lastGoals.includes(todo.id);
  const lastPlayed = sessions
    .map(({ playedAt }) => playedAt)
    .sort()
    .at(-1);
  const away = !time.sitting && lastPlayed ? describeBreak(lastPlayed) : null;
  // After weeks away it opens by itself, and from Recap at any time.
  const since = away
    ? `It's been ${away}.`
    : back && lastPlayed
      ? `You last played ${describeDay(lastPlayed).toLowerCase()}.`
      : null;
  const form = {
    game,
    isOpen: Boolean(time.sitting),
    todos: [
      ...todos.filter(isNext),
      ...todos.filter((todo) => !isNext(todo) && wasGoal(todo)),
      ...todos.filter((todo) => !isNext(todo) && !wasGoal(todo)),
    ],
    lastGoals,
    goingTo: going?.todoId ?? null,
    plan: draft.saved ?? { picked: [], added: [], typed: '' },
    onDraft: draft.keep,
    onCancel: () => {
      void draft.clear();
      close();
    },
    onStarted: async () => {
      await draft.clear();
      close();
    },
  };
  if (since) {
    const earlier = sessions.filter((one) => one.id !== session?.id && one.id !== latest?.id);
    return (
      <StartForm
        {...form}
        page={(goals, button) => (
          <WelcomeBack {...{ game, since, earlier, people, entries, goals, button }} onCancel={form.onCancel}>
            {{ sections: lastTime, going }}
          </WelcomeBack>
        )}
      />
    );
  }
  return (
    <StartForm {...form}>
      <Panel label="Recap" note={latest ? describeDay(latest.playedAt) : undefined}>
        {lastTime.length > 0 || going ? (
          <RecapLines gameId={id} sections={lastTime} going={going} />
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
    </StartForm>
  );
}

type BackProps = {
  game: Game;
  /** How long it has been, such as "It's been 7 weeks." */
  since: string;
  earlier: Session[];
  people: Person[];
  entries: Entry[];
  goals: ReactNode;
  button: ReactNode;
  onCancel: () => void;
  /** What the player did last and where they were going. */
  children: Pick<Recap, 'sections' | 'going'>;
};

const backBoxes = {
  left: 'Where you left off',
  goals: 'Still to do',
  before: 'Before that',
  return: comeBackTo,
  people: "Who's who",
  controls: 'Controls',
};

/** This page is long, so its boxes work as on the game's page and the button stays in sight. */
function WelcomeBack({
  game,
  since,
  earlier,
  entries,
  goals,
  button,
  onCancel,
  children,
  ...props
}: BackProps) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const controls = useControls(game.id);
  const maps = useMaps(game.id) ?? [];
  // To-dos are among the goals already.
  const goBack = entries.filter((entry) => !entry.doneAt && entry.needsReturn && canSolve(entry));
  const people = props.people.filter(({ kind }) => kind === 'person');
  const { shown, moreLabel, showMore } = useMore(shownAtFirst)(people);
  const played = game.playMinutes ? ` ${describePlayTime(game.playMinutes)} played so far.` : '';
  return (
    <>
      {/* Pulling a box down would close the page instead. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <BoxPage
        name="back"
        order="backBoxes"
        boxes={backBoxes}
        startShut={['controls']}
        top={
          <>
            <FormTop title={game.title} onCancel={onCancel} />
            <View>
              <AppText variant="screenTitle">Welcome back</AppText>
              <AppText variant="small">{`${since}${played}`}</AppText>
            </View>
          </>
        }
        footer={
          <View style={styles.footer}>
            <View
              style={[
                styles.width,
                {
                  paddingLeft: space.lg + insets.left,
                  paddingRight: space.lg + insets.right,
                  paddingBottom: Math.max(insets.bottom, space.md),
                },
              ]}>
              {button}
            </View>
          </View>
        }>
        {{
          left:
            children.sections.length > 0 || children.going ? (
              <Panel main label={backBoxes.left}>
                <RecapLines gameId={game.id} {...children} />
                <ListenButton onPress={() => openListen(game.id)} />
              </Panel>
            ) : null,
          goals,
          before:
            earlier.length > 0 ? (
              <Panel label={backBoxes.before}>
                <SessionRows gameId={game.id} sessions={earlier} />
              </Panel>
            ) : null,
          return:
            shutDoors(maps).length + goBack.length > 0 ? (
              <ComeBackTo gameId={game.id} maps={maps} goBack={goBack} all={entries} people={props.people} />
            ) : null,
          people:
            people.length > 0 ? (
              <Panel label={backBoxes.people} note={String(people.length)}>
                <View>
                  {shown.map(({ id, name, status, description, portrait }) => (
                    <LinkRow
                      key={id}
                      label={name}
                      about={[status, description].filter(Boolean).join(' · ') || undefined}
                      picture={portrait && <Thumbnail code={portrait} size={44} />}
                      onPress={() => openPerson(game.id, id)}
                    />
                  ))}
                </View>
                {moreLabel && <Button label={moreLabel} kind="quiet" small onPress={showMore} />}
              </Panel>
            ) : null,
          controls: controls ? <ControlsBox gameId={game.id} /> : null,
        }}
      </BoxPage>
    </>
  );
}

type FormProps = {
  game: Game;
  /** A session is open already, so this only adds goals to it. */
  isOpen: boolean;
  todos: Entry[];
  lastGoals: string[];
  /** The to-do they were going to. */
  goingTo: string | null;
  plan: Plan;
  /** Above the goals. */
  children?: ReactNode;
  /** For Welcome back, a page of another kind around the goals and the button. */
  page?: (goals: ReactNode, button: ReactNode) => ReactNode;
  onDraft: (plan: Plan) => void;
  onCancel: () => void;
  onStarted: () => Promise<void>;
};

function StartForm({
  game,
  isOpen,
  page,
  todos,
  lastGoals,
  goingTo,
  onDraft,
  onStarted,
  ...props
}: FormProps) {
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
            games.undoState(gameId, 'onHold'),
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
  const remembers = page && todos.length > 0;
  const button = (
    <>
      <Problem text={problem} />
      <Button
        label={isOpen ? 'Save goals' : saving ? 'Starting' : sessionWords.start}
        disabled={saving || (isOpen && picked.length === 0 && withTyped.length === 0)}
        onPress={start}
      />
    </>
  );
  const goals = (
    <Panel main label={isOpen ? 'Add goals' : remembers ? backBoxes.goals : 'Goals for this session'}>
      <AppText variant="small">
        {remembers
          ? 'Tick what you want to pick up again, or nothing at all.'
          : "Only if you like. They become to-dos, so what you don't finish is still there next time."}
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
                about={id === goingTo ? goingLabel : lastGoals.includes(id) ? 'From last session' : undefined}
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
  );
  if (page) return page(goals, button);
  return (
    <FormScreen title={game.title} onCancel={props.onCancel}>
      {props.children}
      {goals}
      {button}
    </FormScreen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    footer: {
      alignItems: 'center',
      paddingTop: space.md,
      borderTopWidth: borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.background,
    },
    width: { width: '100%', maxWidth: maxReadingWidth, gap: space.sm },
  });
