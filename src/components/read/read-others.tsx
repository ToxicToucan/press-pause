/** The other things that open to read, such as a session, a review or an achievement. */

import { useMemo } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { progressOf, type Achievement } from '@/domain/journal/achievement';
import type { GameEvent } from '@/domain/journal/event';
import { describeConnection, type Connection } from '@/domain/world/connection';
import { formatDate, today } from '@/domain/basics/dates';
import { readingDocument } from '@/domain/writing/document';
import { withoutHiddenText } from '@/domain/journal/entry';
import { staysInApp } from '@/domain/journal/hidden';
import { toWords } from '@/domain/writing/markdown';
import { gameNotes } from '@/domain/writing/notepad';
import { readSession, readTexts } from '@/domain/writing/reading';
import { thoughtKinds } from '@/domain/games/review';
import { readScript } from '@/domain/writing/script';
import { nothingNew } from '@/domain/sessions/session';
import { useJournal } from '@/state/journal-context';
import {
  useAchievements,
  useConnections,
  useEntries,
  useEvents,
  useGame,
  useNotes,
  usePeople,
  useScript,
  useSessions,
  useThoughts,
} from '@/state/records';
import { useToday } from '@/state/today';
import { space, useTheme } from '@/theme';
import { writeAchievement } from '@/components/journal/achievements';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { endsOf } from '@/components/people-board/connections';
import { Problem, useSave } from '@/components/page/form-screen';
import { HideButton } from '@/components/journal/spoilers';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { describeWhen, writeStop } from '@/components/session/session-list';
import { useUndo } from '@/components/ui/undo';
import {
  openPerson,
  openRating,
  openRead,
  openTab,
  writeConnection,
  writeEvent,
  writeThought,
} from '@/components/journal/game-routes';

import { Passages } from './reading';
import { DeleteButton, gameDocument, ReadRecord, ReadText, type ReadProps } from './read-record';

const byId = <T extends { id: string }>(list: T[] | undefined, id: string) =>
  list && (list.find((item) => item.id === id) ?? null);

/** What the player wrote when they stopped. */
export function ReadSession({ record: id, ...props }: ReadProps) {
  const { game } = props;
  const { sessions } = useJournal();
  const now = useToday();
  const entries = useEntries(game.id);
  const saved = byId(useSessions(game.id), id);
  return (
    <ReadRecord
      {...props}
      kind="session"
      saved={entries ? saved : undefined}
      read={(session) => readSession(session, entries ?? [])}
      toFile={(session) =>
        gameDocument(
          game.title,
          `Session ${formatDate(today(new Date(session.playedAt)))}`,
          readSession(session, withoutHiddenText(entries ?? [])),
        )
      }
      onEdit={() => writeStop(game.id, id)}>
      {(session, reading) => {
        const goals = entries!.filter((entry) => session.goalIds.includes(entry.id));
        return (
          <>
            <Panel main label="Session" note={describeWhen(session, now)}>
              <Passages gameId={game.id} {...reading} />
              {reading.passages.length === 0 && (
                <AppText tone="textMuted">
                  {session.hidden.length > 0 ? 'What you wrote is hidden.' : nothingNew}
                </AppText>
              )}
            </Panel>
            {goals.length > 0 && (
              <Panel label="Goals">
                {goals.map((goal) => (
                  <LinkRow
                    key={goal.id}
                    label={toWords(goal.text)}
                    about={goal.doneAt ? 'Done' : 'Still to do'}
                    onPress={() => openRead({ id: game.id, entry: goal.id })}
                  />
                ))}
              </Panel>
            )}
            <HideButton kind="session" record={saved!} />
            <DeleteButton
              said="Deleted"
              remove={() => sessions.remove(id)}
              restore={() => sessions.restore(id)}
            />
          </>
        );
      }}
    </ReadRecord>
  );
}

/** What the player thought of the game on one day. */
export function ReadThought({ record: id, ...props }: ReadProps) {
  const { game } = props;
  const { reviews } = useJournal();
  const thought = byId(useThoughts(game.id), id);
  return (
    <ReadText
      {...props}
      label={thought ? thoughtKinds[thought.kind] : ''}
      note={thought ? formatDate(thought.day) : undefined}
      fileLabel={thought ? `${thoughtKinds[thought.kind]} ${formatDate(thought.day)}` : ''}
      saved={thought && readTexts([['text', null, thought.text]])}
      onEdit={() => writeThought(game.id, id)}>
      <DeleteButton
        said="Deleted your thoughts"
        remove={() => reviews.remove(id)}
        restore={() => reviews.restore(id)}
      />
    </ReadText>
  );
}

/** The one review of the whole game. */
export function ReadReview(props: Omit<ReadProps, 'record'>) {
  const game = useGame(props.game.id);
  return (
    <ReadText
      {...props}
      label="Your review"
      fileLabel="Review"
      saved={game && readTexts([['text', null, game.review]])}
      onEdit={() => openRating(props.game.id)}
    />
  );
}

/** The free page as it is now. It is saved with every letter, so it is always read fresh. */
export function ReadNotepad(props: Omit<ReadProps, 'record'>) {
  const { id } = props.game;
  const notes = useNotes(id);
  const saved = useMemo(
    () => (notes === undefined ? undefined : readTexts([['text', null, notes]])),
    [notes],
  );
  return (
    <ReadText
      {...props}
      label={gameNotes}
      fileLabel={gameNotes}
      saved={saved}
      // It is written on the page it was opened from.
      onEdit={() => leavePage(() => openTab(id, 'notes'))}
    />
  );
}

/** A script from start to end, to hear how it sounds. */
export function ReadScript(props: Omit<ReadProps, 'record'>) {
  const { id } = props.game;
  const script = useScript(id)?.script;
  const saved = useMemo(() => script && readScript(script), [script]);
  return (
    <ReadText
      {...props}
      label={script?.name ?? ''}
      fileLabel="script"
      saved={saved}
      // Each part is written on a page of its own, which the tab leads to.
      onEdit={() => leavePage(() => openTab(id, 'script'))}
    />
  );
}

/** An achievement, opened to read. */
export function ReadAchievement({ record: id, ...props }: ReadProps) {
  const { game } = props;
  const { achievements } = useJournal();
  const { colors } = useTheme();
  const entries = useEntries(game.id);
  const saved = byId(useAchievements(game.id), id);
  const read = ({ title, notes }: Achievement) =>
    readTexts([
      ['text', null, title],
      ['notes', 'Notes', notes],
    ]);
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  // Read here and not in the function below: the React Compiler took it out of there without the "?", and the
  // page stopped working whenever the achievements weren't read yet.
  const title = saved?.title;
  // Undo puts back the day it had before, not just "earned" or "not earned".
  const earn = (day: string | null, before: string | null) =>
    run(async () => {
      await achievements.setEarned(id, day);
      offerUndo(day ? `Earned “${title}”` : `“${title}” isn’t earned anymore`, () =>
        achievements.setEarned(id, before),
      );
    });
  return (
    <ReadRecord
      {...props}
      kind="achievement"
      saved={entries ? saved : undefined}
      read={read}
      toFile={(achievement) =>
        staysInApp(achievement)
          ? null
          : readingDocument(read(achievement), { about: `${game.title} · Achievement` })
      }
      onEdit={() => writeAchievement(game.id, id)}>
      {({ icon, earnedOn, entryId }, reading) => {
        const linked = entries!.find((entry) => entry.id === entryId);
        return (
          <>
            <Panel main label="Achievement" note={earnedOn ? 'Earned' : undefined}>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <PixelEmoji emoji={icon} color={earnedOn ? colors.accent : colors.textMuted} size={32} />
                <View style={{ flex: 1, gap: 10 }}>
                  <Passages gameId={game.id} {...reading} />
                </View>
              </View>
              {earnedOn && <AppText variant="small">{`Earned ${formatDate(earnedOn)}`}</AppText>}
              {linked && (
                <LinkRow
                  label={linked.text}
                  about={progressOf({ ...linked, text: '' }).label || 'The to-do it goes with'}
                  onPress={() => openRead({ id: game.id, entry: linked.id })}
                />
              )}
              <Problem text={problem} />
              <Button
                label={earnedOn ? 'Not earned yet' : 'Earn'}
                kind={earnedOn ? 'quiet' : 'outline'}
                disabled={saving}
                onPress={() => void earn(earnedOn ? null : today(), earnedOn)}
              />
            </Panel>
            <HideButton kind="achievement" record={saved!} />
            <DeleteButton
              said={`Deleted “${saved!.title}”`}
              remove={() => achievements.remove(id)}
              restore={() => achievements.restore(id)}
            />
          </>
        );
      }}
    </ReadRecord>
  );
}

/** An event the player put on a timeline. */
export function ReadEvent({ record: id, ...props }: ReadProps) {
  const { game } = props;
  const { events } = useJournal();
  const { colors } = useTheme();
  const saved = byId(useEvents(game.id), id);
  const whenOf = ({ day, storyDate }: GameEvent) => (day ? formatDate(day) : storyDate);
  const read = (event: GameEvent) =>
    readTexts([
      ['text', null, event.title],
      ['notes', 'Notes', event.notes],
    ]);
  return (
    <ReadRecord
      {...props}
      kind="event"
      saved={saved}
      read={read}
      toFile={(event) =>
        staysInApp(event)
          ? null
          : readingDocument(read(event), {
              about: [game.title, whenOf(event) ?? 'Event'].join(' · '),
            })
      }
      onEdit={() => writeEvent(game.id, { event: id })}>
      {(event, reading) => (
        <>
          <Panel main label="Event" note={event.day ? undefined : 'In the story'}>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <PixelEmoji emoji={event.icon} color={colors.accent} size={32} />
              <View style={{ flex: 1, gap: 10 }}>
                <Passages gameId={game.id} {...reading} />
              </View>
            </View>
            {whenOf(event) && <AppText variant="small">{whenOf(event)}</AppText>}
          </Panel>
          <HideButton kind="event" record={saved!} />
          <DeleteButton
            said={`Deleted “${saved!.title}”`}
            remove={() => events.remove(id)}
            restore={() => events.restore(id)}
          />
        </>
      )}
    </ReadRecord>
  );
}

/** What two characters or groups are to each other, and the notes that show it. */
export function ReadConnection({ record: id, fromBoard, ...props }: ReadProps & { fromBoard: boolean }) {
  const { game } = props;
  const { connections } = useJournal();
  const entries = useEntries(game.id);
  const people = usePeople(game.id);
  const saved = byId(useConnections(game.id), id);
  const read = (connection: Connection) =>
    readTexts([
      ['ends', null, connection.fromId ? endsOf(connection, people ?? []) : null],
      ['text', null, describeConnection(connection)],
      ['notes', 'Notes', connection.notes],
    ]);
  /** Also when only one of the two has a hidden name. */
  const isHidden = (connection: Connection) =>
    staysInApp(connection) ||
    (people ?? []).some(
      (person) => (person.id === connection.fromId || person.id === connection.toId) && staysInApp(person),
    );
  return (
    <ReadRecord
      {...props}
      kind="connection"
      saved={entries && people ? saved : undefined}
      read={read}
      toFile={(connection) =>
        isHidden(connection)
          ? null
          : readingDocument(read(connection), { about: `${game.title} · Connection` })
      }
      onEdit={() =>
        writeConnection(game.id, {
          connection: id,
          board: fromBoard ? 'yes' : undefined,
        })
      }>
      {(connection, reading) => {
        const ends = people!.filter(({ id: who }) => who === connection.fromId || who === connection.toId);
        const proof = entries!.filter((entry) => connection.entryIds.includes(entry.id));
        return (
          <>
            <Panel main label="Connection">
              <Passages gameId={game.id} {...reading} />
            </Panel>
            {ends.length + proof.length > 0 && (
              <Panel label="About it">
                {ends.map(({ id: who, name, kind }) => (
                  <LinkRow
                    key={who}
                    label={name}
                    about={kind === 'group' ? 'Group' : 'Character'}
                    onPress={() => openPerson(game.id, who)}
                  />
                ))}
                {proof.map((entry) => (
                  <LinkRow
                    key={entry.id}
                    label={toWords(entry.text)}
                    about="What shows it"
                    onPress={() => openRead({ id: game.id, entry: entry.id })}
                  />
                ))}
              </Panel>
            )}
            <HideButton kind="connection" record={saved!} />
            {/* The board has an Undo of its own, which has to know about this. */}
            {!fromBoard && (
              <DeleteButton
                said="Deleted the connection"
                remove={() => connections.remove(id)}
                restore={() => connections.restore(id)}
              />
            )}
          </>
        );
      }}
    </ReadRecord>
  );
}
