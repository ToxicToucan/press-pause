/** Listen: the recap, read aloud. */

import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { thisDevice } from '@/config/desktop';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Panel } from '@/components/page/panel';
import {
  PlayButtons,
  ReadingSpeed,
  ReadingTrouble,
  SpeedButton,
  useReadAloud,
} from '@/components/listen/read-aloud';
import { Screen } from '@/components/page/screen';
import { useFollowLine } from '@/components/listen/follow-line';
import { VoiceOffer } from '@/components/listen/voice-offer';
import { openSource } from '@/components/session/recap';
import { listenModes, narrate, type ListenMode, type Statement } from '@/domain/listen/narration';
import { useJournal } from '@/state/journal-context';
import { useListenMode } from '@/state/preferences';
import { useEntries, useGame, useGoings, usePlaces, useSessions } from '@/state/records';
import { useLitWord } from '@/state/listen/lit-word';
import { listenControls } from '@/state/listen/lock-screen';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

const none: Statement[] = [];

/** The recap read aloud by the phone, with every word of it on the page. */
export default function ListenScreen() {
  const { id, play } = useLocalSearchParams<{ id: string; play?: string }>();
  const styles = useStyles(makeStyles);
  const { settings } = useJournal();
  const game = useGame(id);
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const places = usePlaces(id);
  const goings = useGoings(id);
  const mode = useListenMode();
  // The journal as sentences to read out. They are only made again when something in it changed.
  const statements = useMemo(
    () =>
      sessions && entries && places && goings && mode
        ? narrate(mode, sessions, entries, places, goings)
        : none,
    [sessions, entries, places, goings, mode],
  );
  // Listen was tapped to get here, so it starts by itself, once.
  const reader = useReadAloud(statements, play === 'yes');
  const { index, isOn, asksForVoice } = reader;
  const [picksSpeed, setPicksSpeed] = useState(false);

  const openGamePage = () => router.navigate({ pathname: '/game/[id]', params: { id } });
  if (!game || !sessions || !entries || !places || !goings || !mode || !reader.voice) return <Screen />;

  const open = ({ source }: Statement) => {
    if (!source) return;
    reader.stop();
    openSource(id, source);
  };
  const canListen = !asksForVoice && statements.length > 0;
  return (
    <Screen
      top={
        <>
          <BackLink onPress={() => leavePage(openGamePage)} />
          <View>
            <AppText variant="screenTitle">Listen</AppText>
            <AppText variant="small">{game.title}</AppText>
          </View>
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(listenModes) as ListenMode[]).map((name) => (
              <Chip
                key={name}
                role="radio"
                label={listenModes[name]}
                selected={name === mode}
                onPress={() => void settings.set('listenMode', name)}
              />
            ))}
          </Chips>
          {asksForVoice && statements.length > 0 && <VoiceOffer />}
        </>
      }
      // The page follows the voice, so Pause stays in sight.
      tabs={
        canListen
          ? (pinned) => (
              <View style={pinned && styles.pinned}>
                <PlayButtons reader={reader} label="Play" />
              </View>
            )
          : undefined
      }>
      {/* One row, so more of the words show. The question about a better voice leads to the same page. */}
      {!asksForVoice && (
        <View style={styles.settings}>
          {canListen && <SpeedButton reader={reader} onPress={() => setPicksSpeed(!picksSpeed)} />}
          <View style={styles.voice}>
            <Button
              label="Voice and names"
              kind="quiet"
              onPress={() => {
                reader.stop();
                router.push('/voice');
              }}
            />
          </View>
        </View>
      )}
      {canListen && picksSpeed && <ReadingSpeed reader={reader} />}
      <ReadingTrouble reader={reader} />
      <Panel main label={listenModes[mode]}>
        {statements.length === 0 && (
          <AppText tone="textMuted">
            {mode === 'objectives'
              ? 'No open to-dos.'
              : mode === 'discoveries'
                ? 'Nothing left to solve.'
                : 'Nothing to read yet. When you end a session, leave yourself a line about where you are.'}
          </AppText>
        )}
        {statements.map((statement, at) => {
          const isNow = isOn && at === index;
          if (!statement.source) {
            return (
              <AppText
                key={statement.id}
                variant="small"
                tone={isNow ? 'link' : undefined}
                accessibilityRole="header">
                {statement.text.replace(/\.$/, '')}
              </AppText>
            );
          }
          return (
            <Pressable
              key={statement.id}
              accessibilityRole="button"
              accessibilityHint="Opens it"
              onPress={() => open(statement)}
              style={({ pressed }) => [styles.line, isNow && styles.now, pressed && styles.pressed]}>
              {isNow ? (
                <SaidLine id={statement.id} text={statement.text} />
              ) : (
                <AppText>{statement.text}</AppText>
              )}
            </Pressable>
          );
        })}
      </Panel>
      <AppText variant="small">
        Your {thisDevice} reads this itself, so it works offline and nothing is sent. Hidden parts are left
        out.{' '}
        {listenControls
          ? 'It goes on while the phone is locked, where the controls only say “Recap”. A call or taking off headphones pauses it.'
          : 'It pauses when you leave the app.'}
      </AppText>
    </Screen>
  );
}

/** The line that is being said, with the word it is at. Only this is drawn again for each word. */
function SaidLine({ id, text }: { id: string; text: string }) {
  const styles = useStyles(makeStyles);
  const view = useRef<ViewInstance>(null);
  useFollowLine(view, id);
  const lit = useLitWord();
  const parts = text.split(/(\s+)/);
  // Words and the spaces between them take turns.
  const at = lit === null ? -1 : lit * 2;
  if (!parts[at]) return <AppText ref={view}>{text}</AppText>;
  return (
    <AppText ref={view} accessibilityLabel={text}>
      {parts.slice(0, at).join('')}
      <Text testID="word-now" style={styles.word}>
        {parts[at]}
      </Text>
      {parts.slice(at + 1).join('')}
    </AppText>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    line: {
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: space.xs,
      paddingLeft: space.sm,
      borderLeftWidth: borderWidth * 2,
      borderColor: 'transparent',
    },
    now: { borderColor: colors.accent, backgroundColor: colors.header },
    word: { color: colors.onSelected, backgroundColor: colors.selected },
    pressed: { opacity: 0.6 },
    pinned: { paddingVertical: space.sm },
    settings: { flexDirection: 'row', gap: space.sm },
    voice: { flex: 1 },
  });
