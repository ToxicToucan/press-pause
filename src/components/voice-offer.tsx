import { StyleSheet, View } from 'react-native';

import { megabytes, packIds, voicePacks } from '@/domain/voice-packs';
import { getVoice } from '@/state/get-voice';
import { useJournal, useVoiceOfferDone } from '@/state/journal-provider';
import { canDownloadVoices, stopDownload, usePackState } from '@/state/voice-files';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Panel } from './panel';
import { ProgressBar } from './progress-bar';

/** Undefined while it is looked up. It is asked once. Getting a voice in the settings answers it too. */
export function useVoiceOffer(): 'yes' | 'no' | undefined {
  const isDone = useVoiceOfferDone();
  if (!canDownloadVoices) return 'no';
  if (isDone === undefined) return undefined;
  return isDone ? 'no' : 'yes';
}

/** Asked the first time Listen is tapped. */
export function VoiceOffer() {
  const { settings } = useJournal();
  const kokoro = usePackState('kokoro');
  const kitten = usePackState('kitten');
  const states = { kokoro, kitten };
  const close = () => void settings.set('voiceOffer', 'done');
  const coming = packIds.find((id) => states[id].kind === 'loading');
  const progress = coming && states[coming];

  if (coming && progress?.kind === 'loading') {
    const { label, bytes } = voicePacks[coming];
    return (
      <Panel main label={`Getting ${label}`}>
        <ProgressBar fraction={progress.fraction} />
        <AppText>
          {megabytes(progress.fraction * bytes)} of {megabytes(bytes)}
        </AppText>
        <Button label="Listen now with the phone's voice" kind="outline" onPress={close} />
        <Button label="Stop the download" kind="quiet" onPress={() => stopDownload(coming)} />
      </Panel>
    );
  }
  return (
    <Panel main label="Want a better voice?">
      <AppText>Your phone&apos;s own voice can sound flat. You can download a better one for free.</AppText>
      {packIds.some((id) => states[id].kind === 'failed') && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          The download didn&apos;t finish. Check your connection and the space on your phone, then try again.
        </AppText>
      )}
      {packIds.map((id, at) => {
        const { label, about, bytes } = voicePacks[id];
        return (
          <View key={id} style={styles.pack}>
            <Button
              label={`${label}, ${megabytes(bytes)}`}
              kind={at === 0 ? 'primary' : 'outline'}
              onPress={() => void getVoice(settings, id)}
            />
            <AppText variant="small">{about}</AppText>
          </View>
        );
      })}
      <Button label="Not now" kind="quiet" onPress={close} />
      <AppText variant="small">
        It comes from Hugging Face, a site that hosts voices. Nothing from your journal is sent. You can add,
        switch or remove voices later under &quot;Voice, speed and names&quot;.
      </AppText>
    </Panel>
  );
}

const styles = StyleSheet.create({ pack: { gap: space.xs } });
