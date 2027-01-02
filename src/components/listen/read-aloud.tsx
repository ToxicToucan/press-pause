/** Hearing a page read, with its buttons. */

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import type { Statement } from '@/domain/listen/narration';
import { skipSeconds } from '@/domain/listen/skip';
import { voiceSpeeds } from '@/domain/listen/voice';
import { whenUnlocked } from '@/state/app-lock';
import { useJournal } from '@/state/journal-context';
import { useVoiceChoice } from '@/state/preferences';
import type { LockScreenTitle } from '@/state/listen/lock-screen';
import { useNarrator } from '@/state/listen/narrator';
import { canDownloadVoices } from '@/state/listen/voice-files';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { PauseMark, StartMark } from '@/components/session/pause-mark';

import { SpeedPicker } from './speed-picker';

/**
 * Everything a page needs to read itself aloud. With `startsItself` it does so once, as soon as it can. It
 * goes quiet when another page covers this one.
 * `more` is for a page that gets longer while it is read.
 */
export function useReadAloud(
  statements: Statement[],
  startsItself: boolean,
  title?: LockScreenTitle,
  more?: 'coming' | 'all',
) {
  const voice = useVoiceChoice();
  const narrator = useNarrator(statements, voice, title, more);
  // The question about a better voice comes first, the very first time.
  const asksForVoice = canDownloadVoices && voice?.wasOffered === false;
  const waits = useRef(startsItself);
  const [wasTapped, setWasTapped] = useState(startsItself);
  const { play, stop } = narrator;
  const isReady = voice !== undefined && !asksForVoice && statements.length > 0;
  useEffect(() => {
    if (!waits.current || !isReady) return;
    return whenUnlocked(() => {
      waits.current = false;
      play();
    });
  }, [isReady, play]);
  useFocusEffect(useCallback(() => stop, [stop]));

  return {
    ...narrator,
    voice,
    asksForVoice,
    /** Someone wants to listen, and the question about the voice is still open. */
    isAsking: asksForVoice && wasTapped,
    isOn: narrator.state === 'playing' || narrator.state === 'paused',
    listen: () => {
      setWasTapped(true);
      if (isReady) play();
      else waits.current = true;
    },
  };
}

export type ReadAloud = ReturnType<typeof useReadAloud>;

type ButtonProps = {
  reader: ReadAloud;
  label: string;
};

/** What the button says while nothing is said. */
const startWords: Partial<Record<ReadAloud['state'], string>> = {
  paused: 'Go on',
  finished: 'Play again',
  // A voice can be busy or still be on its way, so this isn't the end of it.
  unavailable: 'Try again',
};

/** Starts, pauses and goes on. `label` is what it says before the first time. */
function PlayButton({ reader, label }: ButtonProps) {
  const { state, pause, resume, listen } = reader;
  if (state === 'playing') {
    return <Button label="Pause" icon={(color) => <PauseMark height={16} color={color} />} onPress={pause} />;
  }
  return (
    <Button
      label={startWords[state] ?? label}
      icon={(color) => <StartMark height={16} color={color} />}
      onPress={state === 'paused' ? resume : listen}
    />
  );
}

/** The large controls of the Listen page: play and pause, with some seconds back and forward, and Stop, while it is on. */
export function PlayButtons({ reader, label }: ButtonProps) {
  const { isOn, back, forward, stop, voice } = reader;
  const note = String(voice?.skip ?? skipSeconds);
  return (
    <View style={styles.row}>
      {isOn && <IconButton icon="rewind" note={note} label={`Back ${note} seconds`} onPress={back} />}
      <View style={styles.play}>
        <PlayButton reader={reader} label={label} />
      </View>
      {isOn && (
        <IconButton icon="skip" note={note} noteFirst label={`Forward ${note} seconds`} onPress={forward} />
      )}
      {isOn && <IconButton icon="stop" label="Stop" onPress={stop} />}
    </View>
  );
}

/** The way to hear something: a small speaker, so the words keep the room. `about` says what for VoiceOver. */
export const ListenButton = ({ about, onPress }: { about?: string; onPress: () => void }) => (
  <View style={styles.small}>
    <IconButton icon="speaker" label={about ? `Listen to ${about}` : 'Listen'} onPress={onPress} />
  </View>
);

/** Everything for listening in one low row while a page is read. The speed opens its choices under it. */
export function SmallControls({ reader }: { reader: ReadAloud }) {
  const { state, isOn, back, forward, pause, resume, stop, voice } = reader;
  const [picksSpeed, setPicksSpeed] = useState(false);
  if (!isOn) return null;
  const note = String(voice?.skip ?? skipSeconds);
  const isPaused = state === 'paused';
  return (
    <View style={styles.controls}>
      <View style={[styles.row, styles.wraps]}>
        <IconButton icon="rewind" note={note} label={`Back ${note} seconds`} onPress={back} />
        <IconButton
          icon={isPaused ? 'play' : 'pause'}
          label={isPaused ? 'Go on' : 'Pause'}
          onPress={isPaused ? resume : pause}
        />
        <IconButton icon="skip" note={note} noteFirst label={`Forward ${note} seconds`} onPress={forward} />
        <IconButton icon="stop" label="Stop" onPress={stop} />
        <SpeedButton reader={reader} onPress={() => setPicksSpeed(!picksSpeed)} />
      </View>
      {picksSpeed && <ReadingSpeed reader={reader} />}
    </View>
  );
}

/** Says how fast it reads, and opens or closes the choices, so they only take room when they are asked for. */
export function SpeedButton({ reader: { voice }, onPress }: { reader: ReadAloud; onPress: () => void }) {
  if (!voice) return null;
  const { label, spoken } = voiceSpeeds[voice.speed];
  return (
    <Button
      label={label}
      kind="quiet"
      accessibilityLabel={`Change the speed, now ${spoken}`}
      onPress={onPress}
    />
  );
}

/** Changes how fast it reads, also in the middle of it. */
export function ReadingSpeed({ reader: { voice, changeSpeed } }: { reader: ReadAloud }) {
  const { settings } = useJournal();
  if (!voice) return null;
  return (
    <SpeedPicker
      speed={voice.speed}
      onPick={(speed) => {
        changeSpeed(speed);
        void settings.set('voiceSpeed', speed);
      }}
    />
  );
}

/** Says why nothing is heard, or not yet. */
export function ReadingTrouble({ reader: { state, isPreparing } }: { reader: ReadAloud }) {
  if (isPreparing) {
    return (
      <AppText variant="small" accessibilityLiveRegion="polite">
        Getting the voice ready…
      </AppText>
    );
  }
  if (state !== 'unavailable') return null;
  return (
    <AppText accessibilityLiveRegion="polite">
      This {thisDevice} can&apos;t read aloud right now. Everything it would say is below.
    </AppText>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  wraps: { flexWrap: 'wrap' },
  play: { flex: 1 },
  small: { alignSelf: 'flex-start' },
  controls: { gap: space.sm },
});
