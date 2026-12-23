import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  downloadedVoice,
  megabytes,
  packIds,
  toVoiceId,
  voicePacks,
  type PackId,
} from '@/domain/voice-packs';
import { getVoice } from '@/state/get-voice';
import { useJournal } from '@/state/journal-provider';
import { stopTalking } from '@/state/narrator';
import { removeVoice, stopDownload, usePackState } from '@/state/voice-files';
import { usePace } from '@/state/voice-player';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Panel } from './panel';
import { ProgressBar } from './progress-bar';
import { VoiceRow } from './voice-row';

type Props = { voiceId: string | null; onPick: (voiceId: string | null) => void };

/** The voices to download. They sound better than most that come with the phone. */
export function VoicePacks(props: Props) {
  return (
    <Panel label="Better voices">
      <AppText variant="small">
        A download, then they work offline. They read English. For other alphabets, your phone&apos;s voice
        steps in.
      </AppText>
      {packIds.map((id) => (
        <Pack key={id} id={id} {...props} />
      ))}
    </Panel>
  );
}

const seconds = (value: number) => `${value < 10 ? value.toFixed(1) : Math.round(value)} seconds`;

function Pack({ id, voiceId, onPick }: Props & { id: PackId }) {
  const { settings } = useJournal();
  const { label, about, bytes, voices } = voicePacks[id];
  const state = usePackState(id);
  const pace = usePace();
  const [failed, setFailed] = useState(false);

  const remove = async () => {
    setFailed(false);
    stopTalking();
    try {
      if (downloadedVoice(voiceId)?.packId === id) await settings.set('voice', '');
      removeVoice(id);
    } catch {
      setFailed(true);
    }
  };
  return (
    <View style={styles.pack}>
      <AppText bold accessibilityRole="header">
        {label}
      </AppText>
      <AppText variant="small">{about}</AppText>
      {state.kind === 'loading' && (
        <>
          <ProgressBar fraction={state.fraction} />
          <AppText>
            {megabytes(state.fraction * bytes)} of {megabytes(bytes)}
          </AppText>
          <Button
            label="Stop"
            kind="quiet"
            accessibilityLabel={`Stop getting ${label}`}
            onPress={() => stopDownload(id)}
          />
        </>
      )}
      {(state.kind === 'failed' || failed) && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          {failed
            ? "That didn't work. Try again."
            : "The download didn't finish. Check your connection and the space on your phone, then try again."}
        </AppText>
      )}
      {(state.kind === 'absent' || state.kind === 'failed') && (
        <Button
          label={`Download, ${megabytes(bytes)}`}
          kind="outline"
          accessibilityLabel={`Download ${label}, ${megabytes(bytes)}`}
          onPress={() => void getVoice(settings, id)}
        />
      )}
      {state.kind === 'ready' && (
        <>
          <View accessibilityRole="radiogroup">
            {voices.map((voice) => {
              const own = toVoiceId(id, voice.id);
              return (
                <VoiceRow
                  key={own}
                  name={voice.name}
                  selected={own === voiceId}
                  onPress={() => onPick(own)}
                />
              );
            })}
          </View>
          {pace?.packId === id && (
            <AppText variant="small">
              On this phone, it took {seconds(pace.took)} to get {seconds(pace.plays)} of speech ready.
            </AppText>
          )}
          <Button
            label={`Remove, frees ${megabytes(bytes)}`}
            kind="quiet"
            accessibilityLabel={`Remove ${label}, frees ${megabytes(bytes)}`}
            onPress={() => void remove()}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ pack: { gap: space.sm, paddingVertical: space.sm } });
