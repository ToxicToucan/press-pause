import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Dropdown } from '@/components/dropdown';
import { Field } from '@/components/field';
import { Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import {
  accentsOf,
  addSayAs,
  usualLanguage,
  voicesFor,
  voiceSpeeds,
  withoutSayAs,
  type SayAs,
  type VoiceChoice,
  type VoiceSpeed,
} from '@/domain/voice';
import { useJournal, useVoiceChoice } from '@/state/journal-provider';
import { sayOnce, stopTalking, usePhoneVoices } from '@/state/narrator';
import { space } from '@/theme';

/** Made up, so trying a voice never says anything from the journal. */
const sample = 'You stopped in Lantern Hollow. Next: ask the ferryman about the moon symbol.';

export default function VoiceScreen() {
  const choice = useVoiceChoice();
  const voices = usePhoneVoices();
  const { settings } = useJournal();
  const [picked, setPicked] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => stopTalking, []);
  if (!choice || !voices) return <Screen />;

  const current = voices.find(({ id }) => id === choice.voiceId);
  const accents = accentsOf(voices);
  const language = picked ?? current?.language ?? accents[0]?.id ?? usualLanguage;

  const change = (next: Partial<VoiceChoice>, save: () => Promise<void>) => {
    setFailed(false);
    save().catch(() => setFailed(true));
    sayOnce(sample, { ...choice, ...next }).catch(() => setFailed(true));
  };
  const pickVoice = (voiceId: string | null) =>
    change({ voiceId }, () => settings.set('voice', voiceId ?? ''));
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Voice</AppText>
      {failed && <AppText tone="danger">That didn&apos;t work. Try again.</AppText>}
      <Panel label="Speed">
        <Chips accessibilityRole="radiogroup">
          {(Object.keys(voiceSpeeds) as VoiceSpeed[]).map((speed) => (
            <Chip
              key={speed}
              role="radio"
              label={voiceSpeeds[speed].label}
              selected={speed === choice.speed}
              onPress={() => change({ speed }, () => settings.set('voiceSpeed', speed))}
            />
          ))}
        </Chips>
      </Panel>
      <Panel label="Voice">
        {voices.length === 0 ? (
          <AppText>
            This phone has no voices right now, so Listen shows the words instead. You can add one in the
            iPhone&apos;s Settings, under Accessibility, Read &amp; Speak, Voices.
          </AppText>
        ) : (
          <>
            <AppText variant="small">
              Tap one to hear it. These are the voices on your phone. You can add better ones in the
              iPhone&apos;s Settings, under Accessibility, Read &amp; Speak, Voices.
            </AppText>
            {choice.voiceId && !current && (
              <AppText>
                The voice you picked isn&apos;t on this phone, so the phone picks one for now.
              </AppText>
            )}
            {accents.length > 1 && (
              <Dropdown label="Language" options={accents} value={language} onChange={setPicked} />
            )}
            <View accessibilityRole="radiogroup">
              <VoiceRow
                name="Phone's choice"
                about="American English"
                selected={!current}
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

type RowProps = { name: string; about?: string; selected: boolean; onPress: () => void };

function VoiceRow({ name, about, selected, onPress }: RowProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={about ? `${name}, ${about}` : name}
      accessibilityHint="Picks it and plays a sample"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.name}>
        <AppText bold={selected}>{name}</AppText>
        {about && <AppText variant="small">{about}</AppText>}
      </View>
      {selected && <AppText variant="small">In use</AppText>}
    </Pressable>
  );
}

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
  pressed: { opacity: 0.6 },
});
