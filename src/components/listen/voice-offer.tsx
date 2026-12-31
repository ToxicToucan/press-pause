/** Offers a better voice, the first time. */

import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import { megabytes, voicePacks } from '@/domain/listen/voice-packs';
import { getVoice } from '@/state/listen/get-voice';
import { useJournal } from '@/state/journal-context';
import { offeredPacks, stopDownload, usePackStates } from '@/state/listen/voice-files';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';

import { PackProblem, PackProgress } from './pack-progress';

/** Two are enough for a first question. The page with all voices has the others. */
const firstPacks = offeredPacks.slice(0, 2);

/** Asked once, the first time Listen is tapped. Getting a voice in the settings answers it too. */
export function VoiceOffer() {
  const router = useRouter();
  const { settings } = useJournal();
  const states = usePackStates();
  const close = () => void settings.set('voiceOffer', 'done');
  // This box goes through three states: a voice is on its way, one failed, or nothing was picked yet.
  const coming = offeredPacks.find((id) => ['loading', 'preparing'].includes(states[id].kind));

  if (coming) {
    return (
      <Panel main label={`Getting ${voicePacks[coming].label}`}>
        <PackProgress id={coming} />
        <Button label={`Listen now with the ${thisDevice}'s voice`} kind="outline" onPress={close} />
        {states[coming].kind === 'loading' && (
          <Button label="Stop the download" kind="quiet" onPress={() => stopDownload(coming)} />
        )}
      </Panel>
    );
  }
  const broken = offeredPacks.find((id) => states[id].kind === 'failed');
  return (
    <Panel main label="Want a better voice?">
      <AppText>
        Your {thisDevice}&apos;s own voice can sound flat. You can download a better one for free.
      </AppText>
      {broken && <PackProblem state={states[broken]} />}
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
        You can change voices later under &quot;Voice, speed and names&quot;.
      </AppText>
    </Panel>
  );
}

const styles = StyleSheet.create({ pack: { gap: space.xs } });
