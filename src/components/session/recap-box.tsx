/** The Recap box on a game's page. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { toWords } from '@/domain/writing/markdown';
import { goingLabel, wordsOfGoing } from '@/domain/sessions/going';
import { buildRecap, didIn, didSections } from '@/domain/sessions/recap';
import { useJournal } from '@/state/journal-context';
import { useRecapOpen } from '@/state/preferences';
import { useEntries, useGoings, useSessions } from '@/state/records';
import { useToday } from '@/state/today';
import { space, useTheme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { useHold } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { TabGlyph } from '@/components/tabs/tab-box';
import { openRead, openTimeline, updateGoing } from '@/components/journal/game-routes';

import { RecapLines } from './recap';
import {
  describeGoals,
  describeWhen,
  openListen,
  openRecap,
  openWelcomeBack,
  SessionRows,
  writeStop,
} from './session-list';

/**
 * The last note in one line, which opens in place to all of it and every
 * session before it. It stays as the player left it, for all games.
 */
export function RecapBox({ gameId }: { gameId: string }) {
  const { settings } = useJournal();
  const sessions = useSessions(gameId);
  const entries = useEntries(gameId);
  const goings = useGoings(gameId);
  const saved = useRecapOpen();
  const now = useToday();
  // Opens at once, without waiting for the save.
  const [picked, setPicked] = useState<boolean | null>(null);
  if (!sessions || !entries || !goings || saved === undefined) return null;

  const isOpen = picked ?? saved;
  const onToggle = () => {
    setPicked(!isOpen);
    // If this can't be saved it is only closed again next time.
    settings.set('recapOpen', isOpen ? 'no' : 'yes').catch(() => undefined);
  };
  const recap = buildRecap(sessions, entries, [], goings);
  const { session, latest, going } = recap;
  // Only what was done and what comes next. The journal is right below.
  const sections = recap.sections.filter(({ id }) => id === 'next' || didSections.includes(id));
  const done = sections.find(({ id }) => id === 'finished')?.lines.map(({ id }) => id) ?? [];
  const others = sessions.filter(({ id }) => id !== session?.id && id !== latest?.id);
  // One that is listed as done there needs no second line.
  const goals = session
    ? describeGoals(
        session,
        entries.filter(({ id }) => !done.includes(id)),
      )
    : [];
  const next = going && !going.todo?.doneAt ? wordsOfGoing(going) : null;
  const did = session ? didIn(session) || 'Hidden stopping point' : toWords(latest?.notes ?? 'No note yet');
  return (
    <Panel
      lined
      label="Recap"
      // Open, the half about what they did says when.
      note={latest && !(isOpen && latest === session) ? describeWhen(latest, now) : undefined}
      fold={{ isOpen, onToggle }}
      menu={[
        { label: 'Listen', onPress: () => openListen(gameId) },
        { label: 'Full recap', onPress: () => openRecap(gameId) },
        { label: 'Timeline', onPress: () => openTimeline(gameId) },
        ...(sessions.length > 0 ? [{ label: 'Welcome back', onPress: () => openWelcomeBack(gameId) }] : []),
      ]}>
      {!isOpen && <Summary text={next ?? did} isGoing={next !== null} muted={!session} onPress={onToggle} />}
      {isOpen && (
        <>
          <RecapLines
            gameId={gameId}
            sections={sections}
            going={going}
            when={session ? describeWhen(session, now) : undefined}
          />
          {session && sections.length === 0 && <AppText>{did}</AppText>}
          {goals.length > 0 && <AppText variant="small">{goals.join('\n')}</AppText>}
          {(session || going) && (
            <Button label="Update" kind="outline" small onPress={() => updateGoing(gameId)} />
          )}
          {!session && !going && (
            <>
              <AppText tone="textMuted">
                When you end a session, leave yourself a line about where you are and what comes next.
              </AppText>
              <Button label="Write where I left off" kind="quiet" small onPress={() => writeStop(gameId)} />
            </>
          )}
          {sessions.length > 0 && (
            <View style={styles.actions}>
              {session && (
                <View style={styles.action}>
                  <Button
                    label={sections.length > 0 ? 'Full recap' : 'Show it'}
                    kind="quiet"
                    small
                    onPress={() =>
                      sections.length > 0 ? openRecap(gameId) : openRead({ id: gameId, session: session.id })
                    }
                  />
                </View>
              )}
              <View style={styles.action}>
                <Button
                  label="Welcome back"
                  accessibilityHint="Everything you need to pick this game up again"
                  kind="quiet"
                  small
                  onPress={() => openWelcomeBack(gameId)}
                />
              </View>
              <View style={styles.action}>
                <Button
                  label="Timeline"
                  accessibilityHint="Everything that happened in this game, day by day"
                  kind="quiet"
                  small
                  onPress={() => openTimeline(gameId)}
                />
              </View>
            </View>
          )}
          {others.length > 0 && (
            <View>
              <AppText variant="small" accessibilityRole="header">
                {session ? 'Earlier sessions' : 'Sessions'}
              </AppText>
              <SessionRows gameId={gameId} sessions={others} />
            </View>
          )}
        </>
      )}
    </Panel>
  );
}

type SummaryProps = {
  text: string;
  isGoing: boolean;
  muted: boolean;
  onPress: () => void;
};

/** The title bar opens the box for VoiceOver, so this only takes a finger. */
function Summary({ text, isGoing, muted, onPress }: SummaryProps) {
  const { colors } = useTheme();
  const hold = useHold();
  return (
    <Pressable accessible={false} onPress={onPress} onLongPress={hold} style={styles.summary}>
      {isGoing && <TabGlyph name="forward" color={colors.accent} />}
      <AppText
        accessibilityLabel={isGoing ? `${goingLabel}: ${text}` : text}
        numberOfLines={1}
        tone={muted && !isGoing ? 'textMuted' : 'text'}
        style={styles.words}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1 },
});
