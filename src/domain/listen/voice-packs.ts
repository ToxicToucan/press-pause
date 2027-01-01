/** The voices that can be downloaded. Their files are listed in voice-packs.json. */

import { isDesktop } from '@/config/desktop';

import type { SoundStyle } from './voice-sounds';
import saved from './voice-packs.json';

/**
 * Voices the player can download for Listen. Each address names one exact version of the file,
 * and the size and SHA-256 show that all of it arrived. Voice IDs are saved, so they never change.
 */
export type PackId = 'phonon' | 'kokoro' | 'pokka' | 'pocket';
export type KokoroSpeaker = 'heart' | 'michael' | 'emma' | 'isabella' | 'george' | 'fable';
export type PhononSpeaker = 'zoey' | 'easton' | 'bryony' | 'imogen' | 'maeve' | 'hugh' | 'spencer' | 'edwin';
export type PocketSpeaker = 'caro' | 'vera' | 'peter' | 'charles' | 'paul' | 'eve' | 'bill';
export type PokkaSpeaker =
  'reaper' | 'narrator' | 'stuart' | 'arthur' | 'oliver' | 'clara' | 'walter' | 'dean' | 'grace' | 'june';
export type SpeakerId = KokoroSpeaker | PhononSpeaker | PokkaSpeaker | PocketSpeaker;
export type PackSpeaker = {
  id: SpeakerId;
  name: string;
  /** The accent, and if it sounds like a woman or a man. */
  about: string;
  /** When this speaker says words another way than the rest of the pack. */
  style?: SoundStyle;
  /** The name its makers use, where it isn't the ID. */
  called?: string;
  /** How freely it speaks, where that isn't left to its makers. */
  temperature?: number;
};
export type VoiceFile = {
  /** Where it goes in the folder of the voice, and where it is behind the pack's address. */
  path: string;
  bytes: number;
  sha256: string;
  /** For the few that come from somewhere else. */
  url?: string;
};
type VoicePack = {
  label: string;
  about: string;
  /** How the app writes down sounds for it. Null for one that reads the words by itself. */
  style: SoundStyle | null;
  url: string;
  /** All of it together. */
  bytes: number;
  /** For a voice of many files, this only tells one version from another. */
  sha256: string;
  /** Voices of many files are a folder, and the address is the start of theirs. */
  files?: VoiceFile[];
  /** When the phone makes its own version of those files, and only that one stays. */
  compiles?: true;
  /** The first one talks until the player picks another. */
  voices: PackSpeaker[];
};

type SavedPack = VoicePack & {
  /** The same voice for the Windows app, which needs other files. */
  pc?: Pick<VoicePack, 'about' | 'url' | 'bytes' | 'sha256'> & { files: VoiceFile[] };
};
const savedPacks = saved as Record<PackId, SavedPack>;

/** The voices the Windows app can run, with their files. */
export const pcPacks = Object.fromEntries(
  Object.entries(savedPacks).flatMap(([id, { pc, ...pack }]) => (pc ? [[id, { ...pack, ...pc }]] : [])),
) as Partial<Record<PackId, VoicePack & { files: VoiceFile[] }>>;

export const voicePacks: Record<PackId, VoicePack> = isDesktop ? { ...savedPacks, ...pcPacks } : savedPacks;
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

/** The headings every list of voices has, whoever made them. */
export const voiceGroups = ['British men', 'British women', 'American men', 'American women'] as const;
export type VoiceGroup = (typeof voiceGroups)[number];

/** A voice to download, by itself: whose it is, and the ID that is saved when it is picked. */
export type ListedVoice = PackSpeaker & { voiceId: string; packId: PackId; group: VoiceGroup };

/** All voices of these packs, each once. "British man" goes under "British men". */
export const listVoices = (packs: PackId[]): ListedVoice[] =>
  packs.flatMap((packId) =>
    voicePacks[packId].voices.map((speaker) => ({
      ...speaker,
      packId,
      voiceId: toVoiceId(packId, speaker.id),
      group: voiceGroups.find((group) => group.replace(/en$/, 'an') === speaker.about)!,
    })),
  );

/** The ones Mitch likes best have a star until the player changes that. */
const firstFavorites = [
  toVoiceId('pokka', 'reaper'),
  toVoiceId('kokoro', 'heart'),
  toVoiceId('kokoro', 'michael'),
  toVoiceId('phonon', 'maeve'),
  toVoiceId('phonon', 'spencer'),
  toVoiceId('phonon', 'hugh'),
];

/** The voices with a star. A damaged setting counts as none being picked yet. */
export function toFavoriteVoices(saved: string | null): string[] {
  try {
    const list: unknown = JSON.parse(saved ?? '');
    if (Array.isArray(list)) return list.filter((id): id is string => typeof id === 'string');
  } catch {
    // Nothing was saved yet.
  }
  return firstFavorites;
}

export const megabytes = (bytes: number) =>
  bytes < 999_500_000 ? `${Math.round(bytes / 1_000_000)} MB` : `${(bytes / 1e9).toFixed(1)} GB`;
