/** Where the player stopped in a guide or a manual: a page of a PDF, a spot on a website, a moment in a video. */

import { siteOf } from './link-address';

/** `within` is how far into the page the top of the screen was, and less than 0 when it was above that. */
export type PdfPlace = {
  in: 'pdf';
  page: number;
  of: number;
  within?: number;
  /** Two pages beside each other, where there is room. */
  isSpread?: boolean;
};
export type VideoPlace = { in: 'video'; seconds: number; of: number };
/**
 * A spot on a website. The words of the page are never kept: `mark` is a number worked out from those at the
 * top of the screen, `nth` says which of the same ones it is, and `within` how far into it.
 * `share` is how far down the page that was, for when the words have changed.
 */
export type SitePlace = {
  in: 'site';
  /** A guide can have several pages. */
  url: string;
  mark: number | null;
  nth: number;
  within: number;
  share: number;
};
export type ReadingPlace = PdfPlace | VideoPlace | SitePlace;

const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;
const isCount = (value: unknown, least: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= least && value < 1e7;

/** What was saved, or what a website sent. Null for anything that isn't a place, because any site can send words. */
export function toPlace(read: unknown): ReadingPlace | null {
  if (!read || typeof read !== 'object') return null;
  const place = read as Record<string, unknown>;
  if (place.in === 'pdf') {
    const { page, of } = place;
    if (!isCount(page, 1) || !isCount(of, page)) return null;
    const isWithin = typeof place.within === 'number' && Math.abs(place.within) <= 1;
    return {
      in: 'pdf',
      page,
      of,
      ...(isWithin && { within: place.within as number }),
      ...(place.isSpread === true && { isSpread: true }),
    };
  }
  if (place.in === 'video') {
    const { seconds, of } = place;
    return isCount(seconds, 0) && isCount(of, 0) ? { in: 'video', seconds, of } : null;
  }
  if (place.in !== 'site') return null;
  const { url, mark, nth, within, share } = place;
  if (typeof url !== 'string' || url.length > 2000 || !/^https?:\/\//i.test(url)) return null;
  if (!isShare(within) || !isShare(share) || !isCount(nth, 0)) return null;
  const isMark = typeof mark === 'number' && Number.isInteger(mark) && mark >= 0 && mark <= 0xffffffff;
  return { in: 'site', url, mark: isMark ? mark : null, nth, within, share };
}

/** A place as it is saved, with the moment the player was there, which says what they are reading now. */
export type KeptPlace = { place: ReadingPlace; at: number };

export const writePlace = ({ place, at }: KeptPlace): string => JSON.stringify({ ...place, when: at });

/**
 * Where the player stopped reading, and when. Text that can't be read counts as no place at all, and
 * reading starts at the top.
 */
export function parsePlace(saved: string | null): KeptPlace | null {
  try {
    const read = saved ? (JSON.parse(saved) as { when?: unknown }) : null;
    const place = toPlace(read);
    return place && { place, at: Number(read?.when) || 0 };
  } catch {
    return null;
  }
}

/**
 * The address of the page that sent something. An iPhone says it whole. Android says only the site, so there the
 * page's own word counts for the rest, as long as it is on that site.
 */
export const addressOfSender = (known: string, said: unknown): string =>
  typeof said === 'string' &&
  said.length <= 2000 &&
  !/^https?:\/\/[^/]*\//i.test(known) &&
  said.startsWith(`${known}/`)
    ? said
    : known;

/** An ad or a link to another site isn't the guide, so nothing there counts as the place. */
export const isOnSameSite = (guide: string, now: string): boolean => {
  try {
    // Wikipedia sends en.m.wikipedia.org on to en.wikipedia.org.
    const [one, other] = [guide, now].map((url) => siteOf(url).replace('.m.', '.'));
    return one === other || one.endsWith(`.${other}`) || other.endsWith(`.${one}`);
  } catch {
    return false;
  }
};

/** "12:34", or with hours in front. */
export const describeStart = (seconds: number) => {
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const two = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
};

/** Where the player stopped, in a few words. Null at the very start. */
export function describePlace(place: ReadingPlace | null): string | null {
  if (!place) return null;
  if (place.in === 'pdf') return place.page > 1 ? `Page ${place.page} of ${place.of}` : null;
  if (place.in === 'video') {
    if (place.seconds < 5) return null;
    return place.of
      ? `${describeStart(place.seconds)} of ${describeStart(place.of)}`
      : describeStart(place.seconds);
  }
  const percent = Math.round(place.share * 100);
  return percent > 0 ? `${percent}% down the page` : null;
}
