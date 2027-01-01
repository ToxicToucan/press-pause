/** Downloads a voice from start to end. */

import { toVoiceId, voicePacks, type PackId, type SpeakerId } from '@/domain/listen/voice-packs';
import type { SettingsRepository } from '@/storage/settings';

import { downloadVoice } from './voice-files';

/**
 * Downloads a voice and starts using it, with this speaker or else its first one. It goes on when the player
 * leaves the page.
 */
export async function getVoice(
  settings: SettingsRepository,
  id: PackId,
  speaker: SpeakerId = voicePacks[id].voices[0].id,
): Promise<void> {
  if (!(await downloadVoice(id))) return;
  await settings.set('voice', toVoiceId(id, speaker));
  await settings.set('voiceOffer', 'done');
}
