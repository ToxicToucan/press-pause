import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { writeEntry } from '@/components/entries';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { writeStop } from '@/components/session-list';
import { describeDay } from '@/domain/dates';
import { buildRecap, type RecapLine } from '@/domain/recap';
import { useEntries, useGame, usePlaces, useSessions } from '@/state/journal-provider';
import { space } from '@/theme';

export default function RecapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const places = usePlaces(id);
  const openGamePage = () => router.navigate({ pathname: '/game/[id]', params: { id } });
  if (!game || !sessions || !places || !entries) return <Screen />;

  const { session, sections } = buildRecap(sessions, entries, places);
  const open = ({ source }: RecapLine) =>
    source.kind === 'session' ? writeStop(id, source.id) : writeEntry({ id, entry: source.id });

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : openGamePage())} />
      <View>
        <AppText variant="screenTitle">Last session</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>

      {!session && (
        <Panel main label="No stopping point yet">
          <AppText>
            {sections.length > 0
              ? "Here's what you've written so far. Next time you stop, leave yourself a line about where you are."
              : 'When you stop playing, leave yourself a line about where you are and what comes next. It shows up here.'}
          </AppText>
          <Button label="Write where I left off" onPress={() => writeStop(id)} />
        </Panel>
      )}

      {sections.length > 0 && (
        <Panel
          main={Boolean(session)}
          label={session ? 'Your notes' : 'So far'}
          note={session ? describeDay(session.playedAt) : undefined}>
          {sections.map((section) => (
            <View key={section.id}>
              <AppText variant="small" accessibilityRole="header">
                {section.label}
              </AppText>
              {section.lines.map((line) => {
                const day = line.source.kind === 'entry' ? describeDay(line.at) : null;
                const about = [line.count, day].filter(Boolean).join(' · ');
                return (
                  <Pressable
                    key={line.id}
                    accessibilityRole="button"
                    accessibilityLabel={[line.text, line.count, day && `Written ${day}`]
                      .filter(Boolean)
                      .join('. ')}
                    accessibilityHint="Opens where you wrote it"
                    onPress={() => open(line)}
                    style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
                    <AppText>{line.text}</AppText>
                    {about !== '' && <AppText variant="small">{about}</AppText>}
                  </Pressable>
                );
              })}
              {section.more > 0 && (
                <Pressable accessibilityRole="button" onPress={openGamePage} style={styles.line}>
                  <AppText tone="link">{`See ${section.more} more`}</AppText>
                </Pressable>
              )}
            </View>
          ))}
        </Panel>
      )}
      <Button label="Open game page" kind="quiet" onPress={openGamePage} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: 44, justifyContent: 'center', paddingVertical: space.xs },
  pressed: { opacity: 0.6 },
});
