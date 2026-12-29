/** The rules for web links. */

import { ValidationError } from '@/domain/basics/errors';

export const linkKinds = { wiki: 'Wiki', guide: 'Guide', video: 'Video' } as const;
export type LinkKind = keyof typeof linkKinds;

export type LinkDetails = {
  kind: LinkKind;
  url: string;
  /** The player's own name for it. Without one, the site's name shows. */
  label: string | null;
  language: string | null;
  /** Where a video starts, in seconds. */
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
  };

const maxLabelLength = 100;
const maxUrlLength = 2000;

/** Accepts an address with or without https://, and nothing that isn't a web page. */
export function parseUrl(typed: string): string {
  const text = typed.trim();
  if (!text) throw new ValidationError('Paste or type a link first.');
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

export function describeStart(seconds: number): string {
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const two = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}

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
    start: input.kind === 'video' ? parseStart(input.start) : null,
  };
}

export const siteOf = (url: string) => new URL(url).hostname.replace(/^(www|m)\./, '');

export const nameOfLink = ({ label, url }: Pick<LinkDetails, 'label' | 'url'>) => label ?? siteOf(url);

/** The address to open. YouTube and Twitch can start partway in. */
export function addressOf({ url, start }: Pick<LinkDetails, 'url' | 'start'>): string {
  if (!start) return url;
  const address = new URL(url);
  const site = siteOf(url);
  if (site !== 'youtu.be' && !site.endsWith('youtube.com') && !site.endsWith('twitch.tv')) return url;
  address.searchParams.set('t', `${start}s`);
  return address.href;
}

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
