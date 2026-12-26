import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { writeEntry } from '@/components/entries';
import { Panel } from '@/components/panel';
import { PauseMark, StartMark } from '@/components/pause-mark';
import { Screen } from '@/components/screen';
import { SpeedPicker } from '@/components/speed-picker';
import { VoiceOffer } from '@/components/voice-offer';
import { buttonRow } from '@/components/session-button';
import { writeStop } from '@/components/session-list';
import { listenModes, narrate, type ListenMode, type Statement } from '@/domain/narration';
import { whenUnlocked } from '@/state/app-lock';
import {
  useEntries,
  useGame,
  useJournal,
  useListenMode,
  usePlaces,
  useSessions,
  useVoiceChoice,
} from '@/state/journal-provider';
import { listenControls } from '@/state/lock-screen';
import { useNarrator } from '@/state/narrator';
import { canDownloadVoices } from '@/state/voice-files';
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
  const mode = useListenMode();
  const voice = useVoiceChoice();
  const statements = useMemo(
    () => (sessions && entries && places && mode ? narrate(mode, sessions, entries, places) : none),
    [sessions, entries, places, mode],
  );
  const narrator = useNarrator(statements, voice);
  const { state, index, isPreparing } = narrator;
  const asksForVoice = canDownloadVoices && voice?.wasOffered === false;

  // Listen was tapped to get here, so it starts by itself, once.
  const started = useRef(false);
  const start = narrator.play;
  useEffect(() => {
    if (play !== 'yes' || started.current || !voice || statements.length === 0) return;
    // The question about a better voice comes first, the very first time.
    if (asksForVoice) return;
    return whenUnlocked(() => {
      started.current = true;
      start();
    });
  }, [play, voice, statements, start, asksForVoice]);

  const openGamePage = () => router.navigate({ pathname: '/game/[id]', params: { id } });
  if (!game || !sessions || !entries || !places || !mode || !voice) return <Screen />;

  const open = ({ source }: Statement) => {
    if (!source) return;
    narrator.stop();
    if (source.kind === 'session') writeStop(id, source.id);
    else writeEntry({ id, entry: source.id });
  };
  const isOn = state === 'playing' || state === 'paused';
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : openGamePage())} />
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
      {!asksForVoice && statements.length > 0 && state !== 'unavailable' && (
        <View style={buttonRow}>
          <View style={styles.button}>
            {state === 'playing' ? (
              <Button
                label="Pause"
                icon={(color) => <PauseMark height={16} color={color} />}
                onPress={narrator.pause}
              />
            ) : (
              <Button
                label={state === 'paused' ? 'Go on' : state === 'finished' ? 'Play again' : 'Play'}
                icon={(color) => <StartMark height={16} color={color} />}
                onPress={state === 'paused' ? narrator.resume : narrator.play}
              />
            )}
          </View>
          {isOn && (
            <View style={styles.button}>
              <Button label="Stop" kind="outline" onPress={narrator.stop} />
            </View>
          )}
          {isOn && (
            <View style={styles.button}>
              <Button
                label="Previous"
                accessibilityLabel="Previous line"
                kind="quiet"
                onPress={narrator.previous}
              />
            </View>
          )}
          {isOn && (
            <View style={styles.button}>
              <Button
                label="Next"
                accessibilityLabel="Next line"
                kind="quiet"
                disabled={!narrator.next}
                onPress={() => narrator.next?.()}
              />
            </View>
          )}
        </View>
      )}
      {!asksForVoice && statements.length > 0 && state !== 'unavailable' && (
        <SpeedPicker
          speed={voice.speed}
          onPick={(speed) => {
            narrator.changeSpeed(speed);
            void settings.set('voiceSpeed', speed);
          }}
        />
      )}
      {isPreparing && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          Getting the voice ready…
        </AppText>
      )}
      {state === 'unavailable' && (
        <AppText accessibilityLiveRegion="polite">
          This phone can&apos;t read aloud right now. Everything it would say is below.
        </AppText>
      )}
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
              <AppText key={statement.id} variant="small" accessibilityRole="header">
                {statement.text.replace(/\.$/, '')}
              </AppText>
            );
          }
          return (
            <Pressable
              key={statement.id}
              accessibilityRole="button"
              accessibilityHint="Opens where you wrote it"
              onPress={() => open(statement)}
              style={({ pressed }) => [styles.line, isNow && styles.now, pressed && styles.pressed]}>
              <AppText>{statement.text}</AppText>
            </Pressable>
          );
        })}
      </Panel>
      <Button
        label="Voice, speed and names"
        kind="quiet"
        onPress={() => {
          narrator.stop();
          router.push('/voice');
        }}
      />
      <AppText variant="small">
        Your phone reads it by itself, so it works offline and nothing is sent anywhere. Hidden parts are left
        out.{' '}
        {listenControls
          ? 'It goes on while the phone is locked, where the controls only say “Recap”. A call or taking off headphones pauses it.'
          : 'It pauses when you leave the app.'}
      </AppText>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    button: { flexGrow: 1, flexBasis: '40%' },
    line: {
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: space.xs,
      paddingLeft: space.sm,
      borderLeftWidth: borderWidth * 2,
      borderColor: 'transparent',
    },
    now: { borderColor: colors.accent, backgroundColor: colors.header },
    pressed: { opacity: 0.6 },
  });
