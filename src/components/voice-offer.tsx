import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { megabytes, voicePacks } from '@/domain/voice-packs';
import { getVoice } from '@/state/get-voice';
import { useJournal } from '@/state/journal-provider';
import { offeredPacks, stopDownload, usePackStates } from '@/state/voice-files';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { PackProgress } from './pack-progress';
import { Panel } from './panel';

/** Two are enough for a first question. The page with all voices has the others. */
const firstPacks = offeredPacks.slice(0, 2);

/** Asked once, the first time Listen is tapped. Getting a voice in the settings answers it too. */
export function VoiceOffer() {
  const router = useRouter();
  const { settings } = useJournal();
  const states = usePackStates();
  const close = () => void settings.set('voiceOffer', 'done');
  const coming = offeredPacks.find((id) => ['loading', 'preparing'].includes(states[id].kind));

  if (coming) {
    return (
      <Panel main label={`Getting ${voicePacks[coming].label}`}>
        <PackProgress id={coming} />
        <Button label="Listen now with the phone's voice" kind="outline" onPress={close} />
        {states[coming].kind === 'loading' && (
          <Button label="Stop the download" kind="quiet" onPress={() => stopDownload(coming)} />
        )}
      </Panel>
    );
  }
  return (
    <Panel main label="Want a better voice?">
      <AppText>Your phone&apos;s own voice can sound flat. You can download a better one for free.</AppText>
      {offeredPacks.some((id) => states[id].kind === 'failed') && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          The download didn&apos;t finish. Check your connection and the space on your phone, then try again.
        </AppText>
      )}
      {firstPacks.map((id, at) => {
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
      <Button label="Hear the voices first" kind="outline" onPress={() => router.push('/voice')} />
      <Button label="Not now" kind="quiet" onPress={close} />
      <AppText variant="small">
        It comes from Hugging Face or GitHub, sites that host such files. Nothing from your journal is sent.
        You can add, switch or remove voices later under &quot;Voice, speed and names&quot;.
      </AppText>
    </Panel>
  );
}

const styles = StyleSheet.create({ pack: { gap: space.xs } });
