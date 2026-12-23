import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { buildRecap, summarize } from '@/domain/recap';
import { useEntries, useJournal, useRecapOpen, useSessions } from '@/state/journal-provider';

import { AppText } from './app-text';
import { Button } from './button';
import { Panel } from './panel';
import { RecapLines } from './recap';
import { describeGoals, describeWhen, openRecap, SessionRows, writeStop } from './session-list';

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
  const { session, sections } = buildRecap(sessions, []);
  const others = sessions.filter(({ id }) => id !== session?.id);
  const goals = session ? describeGoals(session, entries) : [];
  const summary = session ? summarize(session) : 'No note yet';
  return (
    <Panel lined label="Recap" note={session ? describeWhen(session) : undefined} fold={{ isOpen, onToggle }}>
      {!isOpen && (
        <Pressable accessible={false} onPress={onToggle}>
          <AppText numberOfLines={1} tone={session ? 'text' : 'textMuted'}>
            {summary}
          </AppText>
        </Pressable>
      )}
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
          {session && (
            <Button
              label={sections.length > 0 ? 'Full recap' : 'Show it'}
              kind="quiet"
              small
              onPress={() => (sections.length > 0 ? openRecap(gameId) : writeStop(gameId, session.id))}
            />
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
