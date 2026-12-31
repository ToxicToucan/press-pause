/** Decides what something from another app is: pictures, a link or a note. */

import { parseUrl, siteOf, type LinkKind } from '@/domain/journal/link';
import { youtubeVideoIn } from '@/domain/journal/link-address';

/** What the share extension writes down, in modules/share-in. All of it was made by another app. */
export type Parcel = {
  id: string;
  /** Milliseconds since 1970. */
  at: number;
  pictures: string[];
  /** What a picture was called in the other app, by the name of its file here. */
  names?: Record<string, string>;
  url: string | null;
  title: string | null;
  text: string | null;
};

/** Something another app shared, ready to be put with a game. */
export type SharedIn = { id: string; at: number } & (
  | { kind: 'pictures'; pictures: string[]; names?: Record<string, string> }
  | { kind: 'link'; url: string; name: string }
  | { kind: 'text'; text: string }
  /** Where the file is, and its name without the end. */
  | { kind: 'pdf'; file: string; name: string }
);

const longestName = 100;
/** A note can hold a lot, and a whole web page is still too much. */
const longestText = 10_000;

const wordsIn = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Leaves out anything that isn't a name. */
const toNames = (read: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries(read ?? {}).filter((pair): pair is [string, string] => typeof pair[1] === 'string'),
  );

/** Null when it isn't something the extension wrote. */
export function toParcel(read: unknown): Parcel | null {
  if (!read || typeof read !== 'object') return null;
  const { id, at, pictures, names, url, title, text } = read as Record<string, unknown>;
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) return null;
  return {
    id,
    at: Number(at) || 0,
    // Only names of files beside it.
    pictures: Array.isArray(pictures)
      ? pictures.filter((name): name is string => typeof name === 'string' && /^\w+\.\w+$/.test(name))
      : [],
    names: toNames(names),
    url: wordsIn(url),
    title: wordsIn(title),
    text: wordsIn(text),
  };
}

/**
 * Cuts text to a length and says so with "…". It counts with `Array.from`, because an emoji is two
 * characters to JavaScript and must not be cut in half.
 */
const short = (words: string, most: number) => {
  const letters = Array.from(words);
  return letters.length > most
    ? `${letters
        .slice(0, most - 1)
        .join('')
        .trimEnd()}…`
    : words;
};

/** A web address the journal can keep. Safari adds the words that were selected, which a link doesn't need. */
function webAddress(typed: string | null): string | null {
  try {
    return typed && parseUrl(typed.replace(/#?:~:text=.*$/, ''));
  } catch {
    return null;
  }
}

const address = /https?:\/\/[^\s<>"]+/gi;

/** Many apps share a link as words with the address in them, such as "Look at this: https://…". */
export function toSharedIn({ id, at, pictures, names, url, title, text }: Parcel): SharedIn | null {
  if (pictures.length > 0) return { id, at, kind: 'pictures', pictures, ...(names && { names }) };
  const inText = text?.match(address) ?? [];
  const isOwn = !url && inText.length === 1;
  const link = webAddress(url) ?? (isOwn ? webAddress(inText[0].replace(/[.,;:!?)\]]+$/, '')) : null);
  const rest = wordsIn(isOwn ? text!.replace(inText[0], ' ').replace(/\s+/g, ' ') : text);
  // The words are what somebody selected, or the name of the page.
  const words = rest && webAddress(rest) !== link ? rest : null;
  if (link && Array.from(words ?? '').length <= longestName) {
    return {
      id,
      at,
      kind: 'link',
      url: link,
      name: short((title ?? words ?? '').replace(/\s+/g, ' '), longestName),
    };
  }
  const all = [text ?? title, url && !text?.includes(url) ? url : null].filter(Boolean).join('\n');
  return all ? { id, at, kind: 'text', text: short(all, longestText) } : null;
}

/** A first guess, which the player can change. */
export function kindOfLink(url: string): LinkKind {
  // It plays in the app then, and goes on where the player stopped.
  if (youtubeVideoIn(url)) return 'guide';
  const site = siteOf(url);
  if (/(^|\.)(youtube\.com|youtu\.be|twitch\.tv|vimeo\.com)$/.test(site)) return 'video';
  if (/(^|\.)(fandom\.com|wiki\.gg)$/.test(site) || /wiki/.test(site) || /\/wiki\//.test(url)) return 'wiki';
  return 'guide';
}

/** What is waiting, in a few words. */
export function describeSharedIn(shared: SharedIn): string {
  if (shared.kind === 'link') return shared.name || siteOf(shared.url);
  if (shared.kind === 'text') return 'Some text';
  if (shared.kind === 'pdf') return shared.name || 'A PDF';
  return shared.pictures.length === 1 ? 'A picture' : `${shared.pictures.length} pictures`;
}
