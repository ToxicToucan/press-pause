/** Earlier sessions, and the ways to the pages about one. */

import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/basics/dates';
import type { Entry } from '@/domain/journal/entry';
import { goingLabel, nextOf } from '@/domain/sessions/going';
import { titleOf, toWords } from '@/domain/writing/markdown';
import { describePlayTime, type Session } from '@/domain/sessions/session';
import { useEntries } from '@/state/records';
import { useToday } from '@/state/today';
import { space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useHold } from '@/components/page/box-context';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useShowMore } from '@/components/ui/use-show-more';
import { openRead } from '@/components/journal/game-routes';

/** Opens the form for a new stopping point, or for an old one when `session` is set. */
export const writeStop = (id: string, session?: string) =>
  router.push({ pathname: '/game/[id]/stop', params: { id, session } });

export const openRecap = (id: string) => router.push({ pathname: '/game/[id]/recap', params: { id } });

/** Everything needed to pick a game up again. Starting a session after weeks away leads there too. */
export const openWelcomeBack = (id: string) => router.push({ pathname: '/game/[id]/start', params: { id } });

/** Opens Listen and starts reading, in the way picked last time. */
export const openListen = (id: string) =>
  router.push({ pathname: '/game/[id]/listen', params: { id, play: 'yes' } });

const shownAtFirst = 3;

type ListProps = { gameId: string; sessions: Session[] };

/** Stopping points in the order given, each a way to read it. */
export function SessionRows({ gameId, sessions }: ListProps) {
  const styles = useStyles(makeStyles);
  const entries = useEntries(gameId);
  const { shown, moreLabel, showMore } = useShowMore(shownAtFirst)(sessions);
  return (
    <View>
      {shown.map((session, index) => (
        <SessionRow
          key={session.id}
          session={session}
          next={nextOf(session, entries ?? [])}
          goalLines={describeGoals(session, entries ?? [])}
          first={index === 0}
        />
      ))}
      {moreLabel && (
        <Pressable accessibilityRole="button" onPress={() => showMore()} style={styles.fold}>
          <AppText tone="link">{moreLabel}</AppText>
        </Pressable>
      )}
    </View>
  );
}

/** Such as "Goal, done: Light the lanterns", one per goal. */
export const describeGoals = (session: Session, entries: Entry[]) =>
  entries
    .filter(({ id }) => session.goalIds.includes(id))
    .map(({ text, doneAt }) => `Goal${doneAt ? ', done' : ''}: ${titleOf(text)}`);

/** Such as "Today · 45 min". */
export const describeWhen = ({ playedAt, minutes }: Session, now: Date) =>
  [describeDay(playedAt, now), minutes && describePlayTime(minutes)].filter(Boolean).join(' · ');

type RowProps = {
  session: Session;
  /** Where they were going after it. */
  next: string | null;
  goalLines: string[];
  first: boolean;
};

/** One session in the list. The first thing that was written becomes its title. */
function SessionRow({ session, next, goalLines, first }: RowProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const about = describeWhen(session, useToday());
  const hold = useHold();
  const [main, ...rest] = [
    session.notes,
    session.accomplished,
    session.doing,
    session.place,
    session.saveSlot && `Save: ${session.saveSlot}`,
  ].flatMap((text) => (text ? [toWords(text)] : []));
  const title = main ?? (session.hidden.length > 0 ? 'Hidden stopping point' : 'Played, no note');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${about}. ${[title, ...rest, next && `${goingLabel}: ${toWords(next)}`, ...goalLines].filter(Boolean).join('. ')}`}
      accessibilityHint="Opens it to read, hear or change"
      onPress={() => openRead({ id: session.gameId, session: session.id })}
      onLongPress={hold}
      style={({ pressed }) => [styles.row, first && styles.first, pressed && styles.pressed]}>
      <AppText numberOfLines={2}>{title}</AppText>
      {rest.length > 0 && (
        <AppText variant="small" numberOfLines={3}>
          {rest.join('\n')}
        </AppText>
      )}
      {next && (
        <View style={styles.next}>
          <TabGlyph name="forward" color={colors.textMuted} />
          <AppText variant="small" style={styles.words}>
            {toWords(next)}
          </AppText>
        </View>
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
    next: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    words: { flex: 1 },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    pressed: { opacity: 0.6 },
  });
