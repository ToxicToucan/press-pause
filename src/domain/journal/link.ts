/** The rules for web links. */

import { ValidationError } from '@/domain/basics/errors';

import { pdfIn, siteOf, youtubeVideoIn } from './link-address';
import { describeStart, type ReadingPlace } from './reading-place';

export { describeStart, siteOf };

export const linkKinds = { manual: 'Manual', guide: 'Guide', wiki: 'Wiki', video: 'Video' } as const;
/** What a PDF can be. The others open in a browser, which can't get to a file in the app. */
export const pdfKinds = { manual: linkKinds.manual, guide: linkKinds.guide };
export type LinkKind = keyof typeof linkKinds;

/** These are read in the app and keep the player's place. A YouTube video can be one too. */
export const isGuide = ({ kind }: { kind: LinkKind }) => kind === 'manual' || kind === 'guide';

export type LinkDetails = {
  kind: LinkKind;
  url: string;
  /** The player's own name for it. Without one, the site's name shows. */
  label: string | null;
  language: string | null;
  /** Where a video starts, in seconds, or the page of a PDF. */
  start: number | null;
};

/** What a link is about. All null means the whole game. */
export type LinkOwner = { personId: string | null; placeId: string | null; entryId: string | null };

export type Link = LinkDetails &
  LinkOwner & {
    id: string;
    gameId: string;
    /** Parts the player hid, which the rest leaves out. */
    hidden: string[];
    /** The wiki that names are looked up in. One per game at most. */
    isMain: boolean;
    /** Where the player stopped reading, and when, in milliseconds since 1970. */
    place: ReadingPlace | null;
    readAt: number;
  };

const maxLabelLength = 100;
const maxUrlLength = 2000;

/** Accepts an address with or without https://, and nothing that isn't a web page. */
export function parseUrl(typed: string): string {
  const text = typed.trim();
  if (!text) throw new ValidationError('Paste or type a link first.');
  if (pdfIn(text)) return text;
  // "localhost:80" and "javascript:x" both start like this, and neither belongs here.
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w-]+(\.[\w-]+)+:\d/.test(text);
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `https://${text}`);
  } catch {
    throw new ValidationError("That doesn't look like a web address.");
  }
  if (!/^https?:$/.test(url.protocol))
    throw new ValidationError('Only web links work here, such as https://…');
  if (/\s/.test(text) || !/^[^.]+(\.[^.]+)+$/.test(url.hostname) || url.username || url.password) {
    throw new ValidationError("That doesn't look like a web address.");
  }
  if (url.href.length > maxUrlLength) throw new ValidationError('That link is too long.');
  return url.href;
}

/** "1:02:03", "12:34" or plain minutes such as "12". Empty means the beginning. */
export function parseStart(typed: string): number | null {
  const text = typed.trim();
  if (!text) return null;
  const parts = text.split(':').map(Number);
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(text) || parts.slice(1).some((part) => part > 59)) {
    throw new ValidationError('Write the time as minutes and seconds, such as 12:34.');
  }
  const seconds = parts.length === 1 ? parts[0] * 60 : parts.reduce((total, part) => total * 60 + part, 0);
  return seconds || null;
}

/** The page a link to a PDF always opens at. Empty means where the player stopped. */
export function parsePage(typed: string): number | null {
  const text = typed.trim();
  if (!text) return null;
  const page = Number(text);
  if (!Number.isInteger(page) || page < 1 || page > 99_999) {
    throw new ValidationError('Write the page as a number, such as 12.');
  }
  return page;
}

/** What is in `start`: a page of a PDF, a time in a video or a guide, and nothing for a wiki. */
function startOf({ kind, url, start }: { kind: LinkKind; url: string; start: string }): number | null {
  if (pdfIn(url.trim())) return parsePage(start);
  return kind === 'video' || isGuide({ kind }) ? parseStart(start) : null;
}

/**
 * A link to one page of a PDF, such as from a note that was made there. It always opens at that page, and
 * reading on from there doesn't move it.
 */
export const isToPage = ({ url, start }: Pick<LinkDetails, 'url' | 'start'>): boolean =>
  start !== null && pdfIn(url) !== null;

/** Checks what was typed on the form of a link. */
export function parseLink(input: {
  kind: LinkKind;
  url: string;
  label: string;
  language: string;
  start: string;
}): LinkDetails {
  const label = input.label.trim();
  const language = input.language.trim();
  if (Array.from(label).length > maxLabelLength || Array.from(language).length > maxLabelLength) {
    throw new ValidationError(`Keep the name under ${maxLabelLength} characters.`);
  }
  return {
    kind: input.kind,
    url: parseUrl(input.url),
    label: label || null,
    language: language || null,
    start: startOf(input),
  };
}

export const nameOfLink = ({ label, url }: Pick<LinkDetails, 'label' | 'url'>) => label ?? siteOf(url);

/** The address to open. YouTube and Twitch can start partway in. */
export function addressOf({ url, start }: Pick<LinkDetails, 'url' | 'start'>): string {
  if (!start || pdfIn(url)) return url;
  const address = new URL(url);
  const site = siteOf(url);
  if (site !== 'youtu.be' && !site.endsWith('youtube.com') && !site.endsWith('twitch.tv')) return url;
  address.searchParams.set('t', `${start}s`);
  return address.href;
}

/** What the PDF of a website is called. It fits in the form of a link, where it can be changed. */
export const nameOfSaved = (name: string): string => {
  const end = ', saved';
  return `${Array.from(name)
    .slice(0, maxLabelLength - end.length)
    .join('')}${end}`;
};

/** The link in Markdown. A PDF is only on the phone, so there is nothing to follow. */
export const asMarkdown = (link: Pick<LinkDetails, 'label' | 'url' | 'start'>, name = nameOfLink(link)) =>
  pdfIn(link.url)
    ? `${name} (a PDF in the app)`
    : `[${name}](${addressOf(link).replace(/[()]/g, (mark) => (mark === '(' ? '%28' : '%29'))})`;

/** The whole game's manual, for its case. The oldest one that isn't hidden. */
export const manualOf = (links: readonly Link[]): Link | undefined =>
  links.find(
    ({ kind, hidden, personId, placeId, entryId }) =>
      kind === 'manual' && !hidden.includes('url') && !personId && !placeId && !entryId,
  );

/** What the drop-down of the Guides box picks from. */
export const guideTypes = { manual: 'Manual', pdf: 'PDF', site: 'Website', video: 'Video' } as const;
export type GuideType = keyof typeof guideTypes;

/** How it is read. A hidden one has no address. A manual is that first, whether it is a PDF or a website. */
export const mediumOf = (url: string): Exclude<GuideType, 'manual'> =>
  pdfIn(url) ? 'pdf' : url && youtubeVideoIn(url) ? 'video' : 'site';
export const typeOfGuide = ({ kind, url }: Pick<Link, 'kind' | 'url'>): GuideType =>
  kind === 'manual' ? 'manual' : mediumOf(url);

/** Manuals and guides about the whole game: what was read last comes first, then manuals, then the oldest. */
export const guidesOf = (links: readonly Link[]): Link[] =>
  links
    .filter((link) => isGuide(link) && !link.personId && !link.placeId && !link.entryId)
    .sort((a, b) => b.readAt - a.readAt || Number(b.kind === 'manual') - Number(a.kind === 'manual'));

export const webSearch = (words: string) => `https://www.google.com/search?q=${encodeURIComponent(words)}`;

/** A search page inside the player's wiki, or on the web when there is no wiki to search. */
export function searchFor(name: string, game: string, wiki: string | null): string {
  if (!wiki) return webSearch(`${name} ${game} wiki`);
  const { origin, pathname } = new URL(wiki);
  // Most game wikis run MediaWiki. Fandom puts the language in front, as in /ja/wiki/.
  const pages = /^(\/[a-z]{2}(?:-[a-z]{2,4})?)?\/wiki\//i.exec(pathname);
  if (!pages && !/\.(fandom\.com|wiki\.gg)$/.test(siteOf(wiki))) {
    return webSearch(`site:${siteOf(wiki)} ${name}`);
  }
  const words = encodeURIComponent(name);
  // Fandom reads query and every other MediaWiki reads search.
  return `${origin}${pages?.[1] ?? ''}/wiki/Special:Search?search=${words}&query=${words}`;
}
