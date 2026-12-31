/** Picks the voice for Listen. */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { isDesktop, thisDevice } from '@/config/desktop';
import { isAndroid } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SpeedPicker } from '@/components/listen/speed-picker';
import { useUndo } from '@/components/ui/undo';
import { VoiceList } from '@/components/listen/voice-list';
import { VoicePacks } from '@/components/listen/voice-packs';
import { VoiceRow } from '@/components/listen/voice-row';
import {
  accentsOf,
  addSayAs,
  usualLanguage,
  voicesFor,
  withoutSayAs,
  type SayAs,
  type VoiceChoice,
} from '@/domain/listen/voice';
import { skipChoices } from '@/domain/listen/skip';
import { downloadedVoice } from '@/domain/listen/voice-packs';
import { useJournal } from '@/state/journal-context';
import { useVoiceChoice } from '@/state/preferences';
import { sayOnce, stopTalking, usePhoneVoices } from '@/state/listen/narrator';
import { stopSample } from '@/state/listen/voice-samples';
import { canDownloadVoices, useReadyPacks } from '@/state/listen/voice-files';
import { space } from '@/theme';

/** Made up, so trying a voice never says anything from the journal. */
const sample = 'You stopped in Lantern Hollow. Next: ask the ferryman about the moon symbol.';

/** Where voices are added. */
const voiceSettings = isDesktop
  ? 'Windows Settings, under Time & language, Speech'
  : isAndroid
    ? "the phone's Settings, under Text-to-speech output"
    : "the iPhone's Settings, under Accessibility, Read & Speak, Voices";

/** Picks the voice that reads aloud, and how fast. */
export default function VoiceScreen() {
  const choice = useVoiceChoice();
  // iOS can take long to list them, and the page doesn't wait for that.
  const listed = usePhoneVoices();
  const { settings } = useJournal();
  const [picked, setPicked] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const ready = useReadyPacks();
  useEffect(() => stopTalking, []);
  if (!choice) return <Screen />;

  const voices = listed ?? [];
  const current = voices.find(({ id }) => id === choice.voiceId);
  const downloaded = downloadedVoice(choice.voiceId);
  const isDownloaded = downloaded !== null && ready.includes(downloaded.packId);
  const accents = accentsOf(voices);
  // The accent in view: the one that was tapped, that of the voice in use, or else the first.
  const language = picked ?? current?.language ?? accents[0]?.id ?? usualLanguage;

  // Each choice is heard at once, so nobody has to go back to Listen to try it.
  const change = (next: Partial<VoiceChoice>, save: () => Promise<void>) => {
    setFailed(false);
    stopSample();
    save().catch(() => setFailed(true));
    sayOnce(sample, { ...choice, ...next }).catch(() => setFailed(true));
  };
  const pickVoice = (voiceId: string | null) =>
    change({ voiceId }, () => settings.set('voice', voiceId ?? ''));
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Listen&apos;s voice</AppText>
      {failed && <AppText tone="danger">That didn&apos;t work. Try again.</AppText>}
      <Panel label="Speed and skips">
        <SpeedPicker
          speed={choice.speed}
          onPick={(speed) => change({ speed }, () => settings.set('voiceSpeed', speed))}
        />
        <AppText variant="small">Back and forward go this many seconds:</AppText>
        <Chips accessibilityRole="radiogroup" accessibilityLabel="Skips">
          {skipChoices.map((seconds) => (
            <Chip
              key={seconds}
              role="radio"
              label={String(seconds)}
              accessibilityLabel={`Skip ${seconds} seconds`}
              selected={seconds === choice.skip}
              onPress={() => {
                setFailed(false);
                settings.set('listenSkip', String(seconds)).catch(() => setFailed(true));
              }}
            />
          ))}
        </Chips>
      </Panel>
      {canDownloadVoices && <VoiceList voiceId={choice.voiceId} onPick={pickVoice} />}
      {canDownloadVoices && <VoicePacks voiceId={choice.voiceId} />}
      <Panel label={canDownloadVoices ? `Your ${thisDevice}'s voices` : 'Voice'}>
        {!listed ? (
          <AppText accessibilityLiveRegion="polite">Getting your {thisDevice}&apos;s voices…</AppText>
        ) : voices.length === 0 ? (
          <AppText>
            This {thisDevice} has no voices right now, so Listen shows the words instead. You can add one in{' '}
            {voiceSettings}.
          </AppText>
        ) : (
          <>
            <AppText variant="small">
              Tap one to hear it. These are the voices on your {thisDevice}. You can add
              {isDesktop ? ' more' : ' better ones'} in {voiceSettings}.
            </AppText>
            {choice.voiceId && !current && !isDownloaded && (
              <AppText>
                The voice you picked isn&apos;t on this {thisDevice}, so the {thisDevice} picks one for now.
              </AppText>
            )}
            {accents.length > 1 && (
              <Dropdown label="Language" options={accents} value={language} onChange={setPicked} />
            )}
            <View accessibilityRole="radiogroup">
              <VoiceRow
                name={isDesktop ? "The PC's choice" : "Phone's choice"}
                about="American English"
                selected={!current && !isDownloaded}
                onPress={() => pickVoice(null)}
              />
              {voicesFor(voices, language).map((voice) => (
                <VoiceRow
                  key={voice.id}
                  name={voice.name}
                  about={voice.better ? 'Better quality' : undefined}
                  selected={voice.id === current?.id}
                  onPress={() => pickVoice(voice.id)}
                />
              ))}
            </View>
          </>
        )}
      </Panel>
      <Pronunciations choice={choice} />
    </Screen>
  );
}

/** Names that the voice says wrong, each with how to say it instead. */
function Pronunciations({ choice }: { choice: VoiceChoice }) {
  const { settings } = useJournal();
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [typed, setTyped] = useState<SayAs>({ word: '', say: '' });
  const { sayAs } = choice;
  const keep = (list: SayAs[]) => settings.set('sayAs', JSON.stringify(list));
  const change = (part: Partial<SayAs>) => {
    clearProblem();
    setTyped({ ...typed, ...part });
  };
  return (
    <Panel label="How to say it">
      <AppText variant="small">
        For names the voice gets wrong. This changes the sound only, never your notes.
      </AppText>
      {sayAs.map(({ word, say }) => (
        <View key={word} style={styles.row}>
          <View style={styles.name}>
            <AppText>{word}</AppText>
            <AppText variant="small">{say}</AppText>
          </View>
          <Button
            label="Hear"
            kind="quiet"
            small
            accessibilityLabel={`Hear ${word}`}
            onPress={() => void sayOnce(word, choice).catch(() => undefined)}
          />
          <Button
            label="Remove"
            kind="quiet"
            small
            accessibilityLabel={`Remove ${word}`}
            onPress={() =>
              void run(async () => {
                await keep(withoutSayAs(sayAs, word));
                offerUndo(`Removed ${word}`, () => keep(sayAs));
              })
            }
          />
        </View>
      ))}
      <Field label="Name" placeholder="Nyx" value={typed.word} onChangeText={(word) => change({ word })} />
      <Field
        label="Say it like"
        placeholder="Nicks"
        autoCorrect={false}
        value={typed.say}
        onChangeText={(say) => change({ say })}
      />
      <Problem text={problem} />
      <Button
        label="Save and hear it"
        kind="outline"
        disabled={saving}
        onPress={() =>
          void run(async () => {
            const list = addSayAs(sayAs, typed);
            await keep(list);
            setTyped({ word: '', say: '' });
            sayOnce(typed.word, { ...choice, sayAs: list }).catch(() => undefined);
          })
        }
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
});
