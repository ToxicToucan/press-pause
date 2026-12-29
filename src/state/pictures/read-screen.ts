/** Asks the phone for the words in a picture. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

import type { Part } from '@/domain/pictures/screen-part';
import { joinLooks, type ScreenLine } from '@/domain/pictures/screen-text';

declare class ReadScreen extends NativeModule {
  read(
    address: string,
    part: number[] | null,
  ): Promise<{ width: number; height: number; looks: ScreenLine[][] }>;
}

/** From modules/read-screen. Null where the app was built without it, such as Expo Go. */
const reader = requireOptionalNativeModule<ReadScreen>('ReadScreen');

export const canReadScreens = reader !== null;

/** The words in a picture and the size it was read at. The phone reads it, and nothing is sent. */
export async function readScreen(
  address: string,
  part?: Part,
): Promise<{ width: number; height: number; lines: ScreenLine[] }> {
  if (!reader) throw new Error('This build can’t read pictures.');
  const where = part ? [part.x, part.y, part.width, part.height] : null;
  const { width, height, looks } = await reader.read(address, where);
  return { width, height, lines: joinLooks(looks) };
}
