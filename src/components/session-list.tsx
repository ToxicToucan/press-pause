import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import type { Entry } from '@/domain/entry';
import { describePlayTime, type Session } from '@/domain/session';
import { useEntries } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { useHold } from './box-context';

/** Opens the page for a new stopping point, or for an old one when `session` is set. */
export const writeStop = (id: string, session?: string) =>
  router.push({ pathname: '/game/[id]/stop', params: { id, session } });

export const openRecap = (id: string) => router.push({ pathname: '/game/[id]/recap', params: { id } });

/** Opens Listen and starts reading, in the way picked last time. */
export const openListen = (id: string) =>
  router.push({ pathname: '/game/[id]/listen', params: { id, play: 'yes' } });

const shownAtFirst = 3;

type ListProps = { gameId: string; sessions: Session[] };

/** Stopping points in the order given, each a way to edit it. */
export function SessionRows({ gameId, sessions }: ListProps) {
  const styles = useStyles(makeStyles);
  const entries = useEntries(gameId);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? sessions : sessions.slice(0, shownAtFirst);
  return (
    <View>
      {shown.map((session, index) => (
        <SessionRow
          key={session.id}
          session={session}
          goalLines={describeGoals(session, entries ?? [])}
          first={index === 0}
        />
      ))}
      {shown.length < sessions.length && (
        <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={styles.fold}>
          <AppText tone="link">{`Show all ${sessions.length}`}</AppText>
        </Pressable>
      )}
    </View>
  );
}

/** Such as "Goal, done: Light the lanterns", one per goal. */
export const describeGoals = (session: Session, entries: Entry[]) =>
  entries
    .filter(({ id }) => session.goalIds.includes(id))
    .map(({ text, doneAt }) => `Goal${doneAt ? ', done' : ''}: ${text}`);

/** Such as "Today · 45 min". */
export const describeWhen = ({ playedAt, minutes }: Session) =>
  [describeDay(playedAt), minutes && describePlayTime(minutes)].filter(Boolean).join(' · ');

type RowProps = { session: Session; goalLines: string[]; first: boolean };

function SessionRow({ session, goalLines, first }: RowProps) {
  const styles = useStyles(makeStyles);
  const about = describeWhen(session);
  const hold = useHold();
  const [main, ...rest] = [
    session.place,
    session.doing,
    session.nextStep && `Next: ${session.nextStep}`,
    session.accomplished,
    session.notes,
  ].filter((text): text is string => Boolean(text));
  const title = main ?? (session.hidden.length > 0 ? 'Hidden stopping point' : 'Played, no note');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${about}. ${[title, ...rest, ...goalLines].join('. ')}`}
      accessibilityHint="Opens it to edit"
      onPress={() => writeStop(session.gameId, session.id)}
      onLongPress={hold}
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
      borderColor: colors.panelLine,
    },
    first: { borderTopWidth: 0, paddingTop: 0 },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    pressed: { opacity: 0.6 },
  });
