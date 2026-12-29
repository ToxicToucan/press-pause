/** The pictures of a folder for Obsidian: photos as they are, and drawings as SVG. */

import { toSvg } from '@/domain/sketch/svg';
import { printColors } from '@/theme/sketch-ink';

import type { Journal } from './journal';

const start = 'drawing/';

/** Names a drawing as it is now. One that was drawn on is another picture, because pictures never change. */
export const drawingId = (id: string, updatedAt: string) =>
  `${start}${id}/${Date.parse(updatedAt).toString(36)}`;
export const isDrawing = (pictureId: string) => pictureId.startsWith(start);

/** Reads one picture in base64, or null when it is gone. */
export const pictureFinder =
  (journal: Journal) =>
  async (pictureId: string): Promise<string | null> => {
    if (!isDrawing(pictureId)) return (await journal.games.findPhoto(pictureId))?.data ?? null;
    const found = await journal.sketches.find(pictureId.split('/')[1]);
    return found && btoa(toSvg(found.sketch, printColors));
  };
