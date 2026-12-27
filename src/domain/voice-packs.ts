import type { SoundStyle } from './voice-sounds';
import saved from './voice-packs.json';

/**
 * Voices the player can download for Listen. Each address names one exact version of the file,
 * and the size and SHA-256 show that all of it arrived. Voice IDs are saved, so they never change.
 */
export type PackId = 'phonon' | 'kokoro' | 'pocket' | 'qwen' | 'kitten';
export type KokoroSpeaker = 'heart' | 'michael' | 'emma' | 'isabella' | 'george' | 'fable';
export type PhononSpeaker = 'zoey' | 'easton' | 'bryony' | 'imogen' | 'maeve' | 'hugh' | 'spencer' | 'edwin';
export type PocketSpeaker = 'caro' | 'vera' | 'peter' | 'charles' | 'paul' | 'eve' | 'bill';
export type SpeakerId = KokoroSpeaker | PhononSpeaker | PocketSpeaker | 'ryan' | 'aiden' | 'bella' | 'hugo';
export type PackSpeaker = {
  id: SpeakerId;
  name: string;
  /** The accent, and if it sounds like a woman or a man. */
  about: string;
  /** Evens out speakers who are slow by nature. */
  pace: number;
  /** When this speaker says words another way than the rest of the pack. */
  style?: SoundStyle;
  /** The name its makers use, where it isn't the ID. */
  called?: string;
};
export type VoiceFile = {
  /** Where it goes in the folder of the voice, and where it is behind the pack's address. */
  path: string;
  bytes: number;
  sha256: string;
  /** For the few that come from somewhere else. */
  url?: string;
};
export type VoicePack = {
  label: string;
  about: string;
  /** Not offered any more. Whoever has it keeps it until they use another voice. */
  retired?: true;
  /** How the app writes down sounds for it. Null for one that reads the words by itself. */
  style: SoundStyle | null;
  url: string;
  /** All of it together. */
  bytes: number;
  /** For a voice of many files, this only tells one version from another. */
  sha256: string;
  /** Voices of many files are a folder, and the address is the start of theirs. */
  files?: VoiceFile[];
  /** The first one talks until the player picks another. */
  voices: PackSpeaker[];
};

export const voicePacks = saved as Record<PackId, VoicePack>;
/** The best first. The app suggests the first one this phone can use. */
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

export const megabytes = (bytes: number) =>
  bytes < 999_500_000 ? `${Math.round(bytes / 1_000_000)} MB` : `${(bytes / 1e9).toFixed(1)} GB`;
