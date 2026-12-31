/** The engines behind the voices: getting one, testing it and making room again. */

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import { downloadedVoice, megabytes, voicePacks, type PackId } from '@/domain/listen/voice-packs';
import { voiceSpeeds } from '@/domain/listen/voice';
import { getVoice } from '@/state/listen/get-voice';
import { useJournal } from '@/state/journal-context';
import { stopTalking } from '@/state/listen/narrator';
import { offeredPacks, removeVoice, stopDownload, usePackState } from '@/state/listen/voice-files';
import { timeVoice, type VoiceSpeedResult } from '@/state/listen/voice-speed';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';

import { PackProblem, PackProgress } from './pack-progress';

type Props = { voiceId: string | null };

/** The downloads the better voices come in. Each has several of them. */
export function VoicePacks({ voiceId }: Props) {
  return (
    <Panel label="Downloads">
      <AppText variant="small">
        Each of these has several of the voices above. After a download they work offline.
      </AppText>
      {offeredPacks.map((id) => (
        <Pack key={id} id={id} isSuggested={id === offeredPacks[0]} voiceId={voiceId} />
      ))}
    </Panel>
  );
}

/** The quickest speed without gaps, with some room for a phone that is warm or busy. */
const topSpeed = (perSecond: number) =>
  Object.values(voiceSpeeds).findLast(({ times }) => perSecond * times < 0.8);

/** Times a voice on this phone, when asked. */
function SpeedTest({ id }: { id: PackId }) {
  const [result, setResult] = useState<VoiceSpeedResult | 'running' | { problem: string }>();
  const fits = result && result !== 'running' && 'first' in result ? topSpeed(result.perSecond) : undefined;
  // The test takes a while, and stops when the player leaves the page.
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const run = async () => {
    setResult('running');
    try {
      const found = await timeVoice(id, () => isShown.current);
      if (found) setResult(found);
    } catch (error) {
      setResult({ problem: error instanceof Error ? error.message : String(error) });
    }
  };
  return (
    <>
      <Button
        label={result === 'running' ? 'Testing…' : 'Test speed'}
        kind="outline"
        disabled={result === 'running'}
        accessibilityLabel={`Test the speed of ${voicePacks[id].label}`}
        onPress={() => void run()}
      />
      {result && result !== 'running' && 'problem' in result && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          The test didn&apos;t work. Try again. The reason: {result.problem}
        </AppText>
      )}
      {result && result !== 'running' && 'first' in result && (
        <AppText accessibilityLiveRegion="polite">
          {fits
            ? `Fast enough for this ${thisDevice}, up to ${fits.label}.`
            : `Slow on this ${thisDevice}. Expect gaps.`}{' '}
          It starts after {result.first.toFixed(1)} seconds, then needs {result.perSecond.toFixed(2)} seconds
          for each second of speech.
        </AppText>
      )}
    </>
  );
}

/** One download, with what can be done with it once it is there. */
function Pack({ id, isSuggested, voiceId }: Props & { id: PackId; isSuggested: boolean }) {
  const { settings } = useJournal();
  const { label, about, bytes, voices } = voicePacks[id];
  const state = usePackState(id);
  const [failed, setFailed] = useState(false);

  // A voice that is in use is let go of first, or Listen would look for files that are gone.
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
        {isSuggested ? `${label}, our pick` : label}
      </AppText>
      <AppText variant="small">
        {about} {voices.length} voices.
      </AppText>
      <PackProgress id={id} />
      {state.kind === 'loading' && (
        <Button
          label="Stop"
          kind="quiet"
          accessibilityLabel={`Stop getting ${label}`}
          onPress={() => stopDownload(id)}
        />
      )}
      {failed ? (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t work. Try again.
        </AppText>
      ) : (
        <PackProblem state={state} />
      )}
      {(state.kind === 'absent' || state.kind === 'failed') && (
        <Button
          label={`Download, ${megabytes(bytes)}`}
          kind={isSuggested ? 'primary' : 'outline'}
          accessibilityLabel={`Download ${label}, ${megabytes(bytes)}`}
          onPress={() => void getVoice(settings, id)}
        />
      )}
      {state.kind === 'ready' && (
        <>
          <SpeedTest id={id} />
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
