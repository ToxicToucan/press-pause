/** The way from a page of a PDF to the form of a new note, and what ties the note to that page. */

import type { EntryDraft } from '@/components/journal/entry-draft';
import { writeEntry, type WriteParams } from '@/components/journal/entry-actions';
import { nameOfLink, type Link, type LinkDetails } from '@/domain/journal/link';
import type { ReadingPlace } from '@/domain/journal/reading-place';
import type { Photo } from '@/domain/pictures/picture';
import type { useDraftKeeper } from '@/state/drafts';

import type { Journal } from '@/storage/journal';

import type { MadeOfPdf } from './use-marks';

/** The part of a draft's key that says which page it was made from. */
export const madeFromKey = (guide: string, page: string) => `guide/${guide}/${page}`;

/**
 * Puts what was picked into the draft of the form and opens it. A note from the same page that was never saved
 * gets it at its end, so nothing of either is lost.
 */
export async function openNoteForm(
  keeper: ReturnType<typeof useDraftKeeper>,
  { id: guide, gameId }: Pick<Link, 'id' | 'gameId'>,
  { page, of, within, text, photos }: MadeOfPdf,
): Promise<void> {
  const form = `write/${gameId}/${madeFromKey(guide, String(page))}`;
  const { signal } = new AbortController();
  const [before, pictures] = await Promise.all([
    keeper.get<Partial<EntryDraft>>(form, signal),
    keeper.get<Photo[]>(`photos/${form}`, signal),
  ]);
  if (text) await keeper.keep(form, { ...before, text: [before?.text, text].filter(Boolean).join('\n\n') });
  if (photos.length > 0) await keeper.keep(`photos/${form}`, [...(pictures ?? []), ...photos]);
  writeEntry({
    id: gameId,
    guide,
    page: String(page),
    of: String(of),
    within: within.toFixed(4),
  });
}

/**
 * What a new note keeps of the page it was made from: a link that opens there. The guide itself stays where the
 * player reads it. A hidden guide doesn't give away its name on the note, which isn't hidden.
 */
export function pageOfGuide(
  links: readonly Link[],
  { guide, page, of, within }: Pick<WriteParams, 'guide' | 'page' | 'of' | 'within'>,
): { words: string; from: { link: LinkDetails; place: ReadingPlace } } | undefined {
  const link = links.find(({ id }) => id === guide);
  const start = Number(page);
  if (!link || !Number.isInteger(start) || start < 1) return undefined;
  const isHidden = link.hidden.length > 0;
  const label = isHidden ? 'Hidden guide' : nameOfLink(link);
  return {
    words: isHidden ? `From page ${start} of a hidden guide` : `From page ${start} of “${label}”`,
    from: {
      link: { kind: link.kind, url: link.url, label, language: link.language, start },
      place: {
        in: 'pdf',
        page: start,
        of: Math.max(start, Number(of) || start),
        within: Number(within) || 0,
      },
    },
  };
}

/** The same once it is saved. The address of a hidden guide is only looked up then. */
export async function linkToPage(
  { links }: Pick<Journal, 'links'>,
  guide: string | undefined,
  made: ReturnType<typeof pageOfGuide>,
) {
  if (!made || !guide) return undefined;
  const url = made.from.link.url || (await links.reveal(guide))?.url;
  return url ? { ...made.from, link: { ...made.from.link, url } } : undefined;
}
