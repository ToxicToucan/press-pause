import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import type { Entry } from '@/domain/entry';
import { describePlayTime, type Session } from '@/domain/session';
import { useEntries, useSessions } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Panel } from './panel';

/** Opens the page for a new stopping point, or for an old one when `session` is set. */
export const writeStop = (id: string, session?: string) =>
  router.push({ pathname: '/game/[id]/stop', params: { id, session } });

export const openRecap = (id: string) => router.push({ pathname: '/game/[id]/recap', params: { id } });

const shownAtFirst = 3;

/** Every stopping point of a game, last played first. */
export function SessionList({ gameId }: { gameId: string }) {
  const styles = useStyles(makeStyles);
  const sessions = useSessions(gameId);
  const entries = useEntries(gameId);
  const [showAll, setShowAll] = useState(false);
  if (!sessions?.length) return null;

  const goalsOf = ({ goalIds }: Session) => entries?.filter(({ id }) => goalIds.includes(id)) ?? [];
  const shown = showAll ? sessions : sessions.slice(0, shownAtFirst);
  return (
    <Panel label="Where I left off" note={String(sessions.length)}>
      <View>
        {shown.map((session, index) => (
          <SessionRow key={session.id} session={session} goals={goalsOf(session)} first={index === 0} />
        ))}
        {shown.length < sessions.length && (
          <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={styles.fold}>
            <AppText tone="link">{`Show all ${sessions.length}`}</AppText>
          </Pressable>
        )}
      </View>
    </Panel>
  );
}

type RowProps = { session: Session; goals: Entry[]; first: boolean };

function SessionRow({ session, goals, first }: RowProps) {
  const styles = useStyles(makeStyles);
  const about = [describeDay(session.playedAt), session.minutes && describePlayTime(session.minutes)]
    .filter(Boolean)
    .join(' · ');
  const [main, ...rest] = [
    session.place,
    session.doing,
    session.nextStep && `Next: ${session.nextStep}`,
    session.accomplished,
    session.notes,
  ].filter((text): text is string => Boolean(text));
  const goalLines = goals.map(({ text, doneAt }) => `Goal${doneAt ? ', done' : ''}: ${text}`);
  const title = main ?? (session.hidden.length > 0 ? 'Hidden stopping point' : 'Played, no note');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${about}. ${[title, ...rest, ...goalLines].join('. ')}`}
      accessibilityHint="Opens it to edit"
      onPress={() => writeStop(session.gameId, session.id)}
      style={({ pressed }) => [styles.row, first && styles.first, pressed && styles.pressed]}>
      <AppText numberOfLines={2}>{title}</AppText>
      {rest.length > 0 && (
        <AppText variant="small" numberOfLines={3}>
          {rest.join('\n')}
        </AppText>
      )}
      {goalLines.length > 0 && <AppText variant="small">{goalLines.join('\n')}</AppText>}
      <AppText variant="small">{about}</AppText>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: 48,
      justifyContent: 'center',
      paddingVertical: space.sm,
      borderTopWidth: 1,
      borderColor: colors.line,
    },
    first: { borderTopWidth: 0, paddingTop: 0 },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    pressed: { opacity: 0.6 },
  });
