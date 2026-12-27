import type { SoundStyle } from './voice-sounds';
import saved from './voice-packs.json';

/**
 * Voices the player can download for Listen. Each address names one exact version of the file,
 * and the size and SHA-256 show that all of it arrived. Voice IDs are saved, so they never change.
 */
export type PackId = 'kokoro' | 'phonon' | 'kitten';
export type SpeakerId = 'heart' | 'michael' | 'zoey' | 'easton' | 'bella' | 'hugo';
export type VoicePack = {
  label: string;
  about: string;
  /** Not offered any more. Whoever has it keeps it until they use another voice. */
  retired?: true;
  /** How the app writes down sounds for it. Null for one that reads the words by itself. */
  style: SoundStyle | null;
  url: string;
  bytes: number;
  sha256: string;
  /** Pace evens out speakers who are slow by nature. */
  voices: { id: SpeakerId; name: string; pace: number }[];
};

export const voicePacks = saved as Record<PackId, VoicePack>;
export const packIds = Object.keys(voicePacks) as PackId[];

const separator = ':';
export const toVoiceId = (pack: PackId, speaker: SpeakerId) => `${pack}${separator}${speaker}`;

/** Null for a voice that belongs to the phone. */
export function downloadedVoice(voiceId: string | null) {
  const [packId, speakerId] = voiceId?.split(separator) ?? [];
  const pack = Object.hasOwn(voicePacks, packId ?? '') ? voicePacks[packId as PackId] : undefined;
  const speaker = pack?.voices.find(({ id }) => id === speakerId);
  return pack && speaker ? { packId: packId as PackId, pack, speaker } : null;
}

export const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;
