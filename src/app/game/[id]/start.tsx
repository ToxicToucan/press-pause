/** Welcome back. */

import { Stack, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BoxPage } from '@/components/page/box-page';
import { Button } from '@/components/ui/button';
import { ComeBackTo, comeBackTo } from '@/components/journal/come-back-to';
import { Entries } from '@/components/journal/entries';
import { ControlsBox } from '@/components/session/controls-box';
import { FormTop } from '@/components/page/form-screen';
import { GoalsForm, type GoalPlan } from '@/components/session/goals-form';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Thumbnail } from '@/components/pictures/photo-list';
import { ListenButton } from '@/components/listen/read-aloud';
import { RecapLines } from '@/components/session/recap';
import { Screen } from '@/components/page/screen';
import { useStartSession } from '@/components/session/session-button';
import { openListen, SessionRows } from '@/components/session/session-list';
import { sessionWords } from '@/components/session/session-words';
import { useShowMore } from '@/components/ui/use-show-more';
import { useCancel } from '@/components/page/use-cancel';
import { openPerson } from '@/components/journal/game-routes';
import { describeBreak, describeDay } from '@/domain/basics/dates';
import { canSolve } from '@/domain/journal/note-categories';
import { shutDoors } from '@/domain/maps/map-words';
import type { Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import type { Person } from '@/domain/world/person';
import { buildRecap, didSections, type Recap } from '@/domain/sessions/recap';
import { describePlayTime, type Session } from '@/domain/sessions/session';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import {
  useEntries,
  useGame,
  useGoings,
  useHasControls,
  useMaps,
  usePeople,
  usePlaces,
  usePlayTime,
  useSessions,
} from '@/state/records';
import { useToday } from '@/state/today';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { maxReadingWidth, useScreenInsets } from '@/theme/layout';

const shownAtFirst = 4;
/** The to-dos have their own list below. */
const shownFromLastTime: readonly string[] = [...didSections, 'next', 'latest'];

/** Everything needed to pick a game up again, from Recap at any time. */
export default function StartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const places = usePlaces(id);
  const goings = useGoings(id);
  const time = usePlayTime(id);
  const people = usePeople(id);
  const start = useStartSession();
  const now = useToday();
  const { entries: journal } = useJournal();
  const draft = useDraft<GoalPlan>(`back/${id}`);
  const close = () => leaveToGame(id);
  const cancel = useCancel(draft, close);
  if (!time || !game || !sessions || !entries || !places || !goings || !people || draft.saved === undefined)
    return <Screen />;

  const { session, latest, going, sections } = buildRecap(sessions, entries, places, goings);
  const lastTime = sections.filter((section) => shownFromLastTime.includes(section.id));
  const lastPlayed = sessions
    .map(({ playedAt }) => playedAt)
    .sort()
    .at(-1);
  const away = lastPlayed ? describeBreak(lastPlayed, now) : null;
  const since = away
    ? `It's been ${away}.`
    : lastPlayed
      ? `You last played ${describeDay(lastPlayed, now).toLowerCase()}.`
      : 'You haven’t written about a session yet.';
  const earlier = sessions.filter((one) => one.id !== session?.id && one.id !== latest?.id);
  const isOpen = Boolean(time.sitting);
  return (
    <GoalsForm
      label={backBoxes.goals}
      about="Tick what you want to pick up again, or nothing at all."
      entries={entries}
      goingTo={going?.todoId ?? null}
      saved={draft.saved}
      onDraft={draft.keep}
      button={isOpen ? 'Save goals' : sessionWords.start}
      onSave={async (goals) => {
        if (isOpen) await draft.save((key) => journal.setGoals(id, goals, key));
        // The goals stay here until the time of the other game is right.
        else if (!(await draft.save((key) => start(id, goals, key)))) return;
        close();
      }}>
      {(goals, button) => (
        <WelcomeBack {...{ game, since, earlier, people, entries, goals, button }} onCancel={cancel}>
          {{ sections: lastTime, going }}
        </WelcomeBack>
      )}
    </GoalsForm>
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
  goals: 'Goals',
  pinned: 'Pinned',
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
  const hasControls = useHasControls(game.id);
  const maps = useMaps(game.id) ?? [];
  // To-dos are among the goals already.
  const goBack = entries.filter((entry) => !entry.doneAt && entry.needsReturn && canSolve(entry));
  // Notes only, for the same reason. What is among those to go back for shows there.
  const pinned = entries.filter(
    (entry) => entry.pinned && !entry.doneAt && entry.kind !== 'todo' && !goBack.includes(entry),
  );
  const people = props.people.filter(({ kind }) => kind === 'person');
  const { shown, moreLabel, showMore } = useShowMore(shownAtFirst)(people);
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
          pinned:
            pinned.length > 0 ? (
              <Panel label={backBoxes.pinned} note={String(pinned.length)}>
                <Entries entries={pinned} all={entries} people={props.people} />
              </Panel>
            ) : null,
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
          controls: hasControls ? <ControlsBox gameId={game.id} /> : null,
        }}
      </BoxPage>
    </>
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
