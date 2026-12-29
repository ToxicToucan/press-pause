/** Downloads a voice from start to end. */

import { toVoiceId, voicePacks, type PackId } from '@/domain/listen/voice-packs';
import type { SettingsRepository } from '@/storage/settings';

import { downloadVoice } from './voice-files';

/** Downloads a voice and starts using it. It goes on when the player leaves the page. */
export async function getVoice(settings: SettingsRepository, id: PackId): Promise<void> {
  if (!(await downloadVoice(id))) return;
  await settings.set('voice', toVoiceId(id, voicePacks[id].voices[0].id));
  await settings.set('voiceOffer', 'done');
}
