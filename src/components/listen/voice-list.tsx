/** All better voices in one list, under the same headings whoever made them: hearing, picking and starring one. */

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import {
  listVoices,
  megabytes,
  voiceGroups,
  voicePacks,
  type ListedVoice,
  type SpeakerId,
} from '@/domain/listen/voice-packs';
import { getVoice } from '@/state/listen/get-voice';
import { useJournal } from '@/state/journal-context';
import { stopTalking } from '@/state/listen/narrator';
import { offeredPacks, usePackStates } from '@/state/listen/voice-files';
import { playSample, stopSample } from '@/state/listen/voice-samples';
import type { PackState } from '@/state/pack-state';
import { useFavoriteVoices } from '@/state/preferences';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { Panel } from '@/components/page/panel';
import { Collapsible } from '@/components/touch/motion';

import { VoiceRow } from './voice-row';

const favorites = 'Favorites';
const headings = [favorites, ...voiceGroups] as const;
type Heading = (typeof headings)[number];

const voices = listVoices(offeredPacks);

/** What a voice needs before it can talk. What went wrong is explained further down, with its download. */
function waitsFor({ packId }: ListedVoice, state: PackState): string {
  if (state.kind === 'loading') return `Downloading, ${Math.round(state.fraction * 100)}%`;
  if (state.kind === 'preparing') return 'Getting ready, only once';
  const again = state.kind === 'failed' ? "That didn't work. " : '';
  return `${again}${megabytes(voicePacks[packId].bytes)} download`;
}

type Props = { voiceId: string | null; onPick: (voiceId: string) => void };

/** The voices of every download together. They sound better than most that come with the phone. */
export function VoiceList({ voiceId, onPick }: Props) {
  const { settings } = useJournal();
  const states = usePackStates();
  const starred = useFavoriteVoices();
  const [turned, setTurned] = useState<Partial<Record<Heading, boolean>>>({});
  const [failed, setFailed] = useState(false);
  useEffect(() => stopSample, []);
  if (!starred) return null;

  const hear = (speaker: SpeakerId) => {
    setFailed(false);
    stopTalking();
    playSample(speaker).catch(() => setFailed(true));
  };
  const turnStar = (id: string) => {
    const next = starred.includes(id) ? starred.filter((other) => other !== id) : [...starred, id];
    settings.set('favoriteVoices', JSON.stringify(next)).catch(() => setFailed(true));
  };
  return (
    <Panel label="Better voices">
      <AppText variant="small">
        Tap a name to use that voice, or to download it first. The speaker plays a sample, and a star keeps a
        voice on top. They read English, and your {thisDevice}&apos;s own voice reads other alphabets.
      </AppText>
      {failed && <AppText tone="danger">That didn&apos;t work. Try again.</AppText>}
      <View accessibilityRole="radiogroup">
        {headings.map((heading) => {
          const isTop = heading === favorites;
          // The favorites are in the order they were starred.
          const some = isTop
            ? starred.flatMap((id) => voices.find((one) => one.voiceId === id) ?? [])
            : voices.filter((one) => one.group === heading);
          if (some.length === 0) return null;
          const inUse = some.find((one) => one.voiceId === voiceId && states[one.packId].kind === 'ready');
          // The favorites start open, and so does the group of the voice in use when it isn't one of them.
          const isOpen =
            turned[heading] ?? (isTop || (inUse !== undefined && !starred.includes(inUse.voiceId)));
          return (
            <View key={heading}>
              <GroupHead
                name={heading}
                note={inUse?.name ?? String(some.length)}
                isOpen={isOpen}
                onPress={() => setTurned({ ...turned, [heading]: !isOpen })}
              />
              <Collapsible open={isOpen}>
                {some.map((one) => {
                  const state = states[one.packId];
                  const isReady = state.kind === 'ready';
                  const engine = voicePacks[one.packId].label;
                  const isStarred = starred.includes(one.voiceId);
                  return (
                    <VoiceRow
                      key={one.voiceId}
                      name={one.name}
                      about={[isTop && one.about, engine, !isReady && waitsFor(one, state)]
                        .filter(Boolean)
                        .join('. ')}
                      label={`${one.name}, ${one.about}${isReady ? '' : `. ${waitsFor(one, state)}`}`}
                      hint={isReady ? undefined : 'Gets it and uses it'}
                      selected={isReady && one.voiceId === voiceId}
                      onPress={() => {
                        stopSample();
                        if (isReady) onPick(one.voiceId);
                        else void getVoice(settings, one.packId, one.id);
                      }}>
                      <IconButton icon="speaker" label={`Hear ${one.name}`} onPress={() => hear(one.id)} />
                      <IconButton
                        icon={isStarred ? 'starred' : 'star'}
                        label={
                          isStarred ? `Take ${one.name} out of the favorites` : `Make ${one.name} a favorite`
                        }
                        onPress={() => turnStar(one.voiceId)}
                      />
                    </VoiceRow>
                  );
                })}
              </Collapsible>
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

type HeadProps = { name: string; note: string; isOpen: boolean; onPress: () => void };

/** The name of a group. A tap opens and shuts it. */
function GroupHead({ name, note, isOpen, onPress }: HeadProps) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${note}`}
      accessibilityState={{ expanded: isOpen }}
      aria-expanded={isOpen}
      onPress={onPress}
      style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
      <AppText variant="control" style={styles.sign}>
        {isOpen ? '−' : '+'}
      </AppText>
      <AppText bold style={styles.name}>
        {name}
      </AppText>
      <AppText variant="small">{note}</AppText>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    head: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      borderTopWidth: borderWidth,
      borderColor: colors.panelLine,
    },
    sign: { width: 14 },
    name: { flex: 1 },
    pressed: { opacity: 0.6 },
  });
