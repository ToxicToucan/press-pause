/** Reads the pixels of a map's picture, for turning it into rooms. */

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';

import type { Pixels } from '@/domain/maps/map-reader';
import type { Photo } from '@/domain/pictures/picture';

/** Enough to tell a hallway from its walls, and few enough pixels to go through on a phone. */
const longest = 900;

/** The colors of a saved map. Nothing leaves the phone. */
export async function readPixels({ data, width, height }: Photo): Promise<Pixels> {
  const context = ImageManipulator.manipulate(`data:image/jpeg;base64,${data}`);
  if (Math.max(width, height) > longest) {
    context.resize(width > height ? { width: longest } : { height: longest });
  }
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
  if (!base64) throw new Error('The map came back empty.');
  return decode(
    Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)),
    { useTArray: true },
  );
}
