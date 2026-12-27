import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { toWords } from '@/domain/markdown';
import { buildRecap, summarize } from '@/domain/recap';
import { useEntries, useJournal, useRecapOpen, useSessions } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { useHold } from './box-context';
import { Button } from './button';
import { Panel } from './panel';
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
import { openRead } from './world-links';

/**
 * The last note in one line, which opens in place to all of it and every
 * session before it. It stays as the player left it, for all games.
 */
export function RecapBox({ gameId }: { gameId: string }) {
  const { settings } = useJournal();
  const sessions = useSessions(gameId);
  const entries = useEntries(gameId);
  const saved = useRecapOpen();
  // Opens at once, without waiting for the save.
  const [picked, setPicked] = useState<boolean | null>(null);
  if (!sessions || !entries || saved === undefined) return null;

  const isOpen = picked ?? saved;
  const onToggle = () => {
    setPicked(!isOpen);
    // If this can't be saved it is only closed again next time.
    settings.set('recapOpen', isOpen ? 'no' : 'yes').catch(() => undefined);
  };
  // Without entries it is only the stopping point. The journal is right below.
  const { session, latest, sections } = buildRecap(sessions, []);
  const others = sessions.filter(({ id }) => id !== session?.id && id !== latest?.id);
  const goals = session ? describeGoals(session, entries) : [];
  const summary = session ? summarize(session) : toWords(latest?.notes ?? 'No note yet');
  return (
    <Panel
      lined
      label="Recap"
      note={latest ? describeWhen(latest) : undefined}
      fold={{ isOpen, onToggle }}
      menu={[
        { label: 'Listen', onPress: () => openListen(gameId) },
        { label: 'Full recap', onPress: () => openRecap(gameId) },
        ...(sessions.length > 0 ? [{ label: 'Welcome back', onPress: () => openWelcomeBack(gameId) }] : []),
      ]}>
      {!isOpen && <Summary text={summary} muted={!session} onPress={onToggle} />}
      {isOpen && (
        <>
          <RecapLines gameId={gameId} sections={sections} />
          {session && sections.length === 0 && <AppText>{summary}</AppText>}
          {goals.length > 0 && <AppText variant="small">{goals.join('\n')}</AppText>}
          {!session && (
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
            </View>
          )}
          {others.length > 0 && (
            <View>
              <AppText variant="small" accessibilityRole="header">
                {session ? 'Other sessions' : 'Sessions'}
              </AppText>
              <SessionRows gameId={gameId} sessions={others} />
            </View>
          )}
        </>
      )}
    </Panel>
  );
}

type SummaryProps = { text: string; muted: boolean; onPress: () => void };

/** The title bar opens the box for VoiceOver, so this only takes a finger. */
function Summary({ text, muted, onPress }: SummaryProps) {
  const hold = useHold();
  return (
    <Pressable accessible={false} onPress={onPress} onLongPress={hold}>
      <AppText numberOfLines={1} tone={muted ? 'textMuted' : 'text'}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
});
