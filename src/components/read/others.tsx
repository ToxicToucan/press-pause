import { useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { progressOf } from '@/domain/achievement';
import { describeConnection } from '@/domain/connection';
import { formatDate, today } from '@/domain/dates';
import { toWords } from '@/domain/markdown';
import { readSession, readTexts } from '@/domain/reading';
import { thoughtKinds } from '@/domain/review';
import { nothingNew } from '@/domain/session';
import {
  useAchievements,
  useConnections,
  useEntries,
  useGame,
  useJournal,
  useJournalQuery,
  usePeople,
  useSessions,
  useThoughts,
} from '@/state/journal-provider';
import type { Journal } from '@/storage/journal';
import { space, useTheme } from '@/theme';

import { writeAchievement } from '../achievements';
import { AppText } from '../app-text';
import { Button } from '../button';
import { endsOf } from '../connections';
import { Problem, useSave } from '../form-screen';
import { HideButton } from '../hidden';
import { LinkRow } from '../link-row';
import { Panel } from '../panel';
import { PixelEmoji } from '../pixel-emoji';
import { Passages } from '../reading';
import { describeWhen, writeStop } from '../session-list';
import { useUndo } from '../undo';
import {
  backTo,
  openPerson,
  openRating,
  openRead,
  openTab,
  writeConnection,
  writeThought,
} from '../world-links';
import { DeleteButton, ReadRecord, ReadText, type ReadProps } from './record';

const byId = <T extends { id: string }>(list: T[] | undefined, id: string) =>
  list && (list.find((item) => item.id === id) ?? null);

/** What the player wrote when they stopped. */
export function ReadSession({ record: id, ...props }: ReadProps) {
  const { game } = props;
  const { sessions } = useJournal();
  const entries = useEntries(game.id);
  const saved = byId(useSessions(game.id), id);
  return (
    <ReadRecord
      {...props}
      kind="session"
      saved={entries ? saved : undefined}
      read={readSession}
      onEdit={() => writeStop(game.id, id)}>
      {(session, reading) => {
        const goals = entries!.filter((entry) => session.goalIds.includes(entry.id));
        return (
          <>
            <Panel main label="Session" note={describeWhen(session)}>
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
      saved={game && readTexts([['text', null, game.review]])}
      onEdit={() => openRating(props.game.id)}
    />
  );
}

/** The Notepad as it is now. It is saved with every letter, so it is always read fresh. */
export function ReadNotepad(props: Omit<ReadProps, 'record'>) {
  const { id } = props.game;
  const notes = useJournalQuery(useCallback((journal: Journal) => journal.games.findNotes(id), [id]));
  const saved = useMemo(
    () => (notes === undefined ? undefined : readTexts([['text', null, notes]])),
    [notes],
  );
  return (
    <ReadText
      {...props}
      label="Notepad"
      saved={saved}
      // It is written on the page it was opened from.
      onEdit={() => backTo(() => openTab(id, 'notes'))}
    />
  );
}

export function ReadAchievement({ record: id, ...props }: ReadProps) {
  const { game } = props;
  const { achievements } = useJournal();
  const { colors } = useTheme();
  const entries = useEntries(game.id);
  const saved = byId(useAchievements(game.id), id);
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  const earn = (day: string | null, before: string | null) =>
    run(async () => {
      await achievements.setEarned(id, day);
      offerUndo(day ? `Earned “${saved?.title}”` : `“${saved?.title}” isn’t earned anymore`, () =>
        achievements.setEarned(id, before),
      );
    });
  return (
    <ReadRecord
      {...props}
      kind="achievement"
      saved={entries ? saved : undefined}
      read={({ title, notes }) =>
        readTexts([
          ['text', null, title],
          ['notes', 'Notes', notes],
        ])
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

/** What two characters or groups are to each other, and the notes that show it. */
export function ReadConnection({ record: id, fromBoard, ...props }: ReadProps & { fromBoard: boolean }) {
  const { game } = props;
  const { connections } = useJournal();
  const entries = useEntries(game.id);
  const people = usePeople(game.id);
  const saved = byId(useConnections(game.id), id);
  return (
    <ReadRecord
      {...props}
      kind="connection"
      saved={entries && people ? saved : undefined}
      read={(connection) =>
        readTexts([
          ['ends', null, connection.fromId ? endsOf(connection, people ?? []) : null],
          ['text', null, describeConnection(connection)],
          ['notes', 'Notes', connection.notes],
        ])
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
