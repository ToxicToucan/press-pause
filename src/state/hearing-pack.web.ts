/** What the Windows app uses in place of hearing-pack.ts: the files that type up speech on the PC itself. */

import { isDesktop } from '@/config/desktop';
import pack from '@/domain/writing/hearing-pack.json';

import { pcPack, type PcPack } from './pc-packs';

export const hearingPack: PcPack | null = isDesktop ? pcPack(pack.name, pack.files) : null;
