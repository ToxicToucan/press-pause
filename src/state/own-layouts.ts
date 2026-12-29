/** Saves and deletes page layouts the player made. */

import { writeOwnLayouts, type Layout } from '@/domain/games/layouts';
import type { Journal } from '@/storage/journal';

type Known = { own: Layout[] };

export const keepLayout = ({ settings }: Journal, { own }: Known, layout: Layout) =>
  settings.set('ownLayouts', writeOwnLayouts([...own, layout]));

/** Games that were made with it stay as they are. Gives back what puts it in its place again. */
export async function dropLayout({ settings }: Journal, { own }: Known, name: string) {
  await settings.set('ownLayouts', writeOwnLayouts(own.filter((layout) => layout.name !== name)));
  return () => settings.set('ownLayouts', writeOwnLayouts(own));
}
