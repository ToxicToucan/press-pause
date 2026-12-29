/** What can be told from the address of a link: its site, a PDF on this phone, or a YouTube video. */

/** A PDF the player added has no web address, so its link holds what the file is known by. */
const pdfAddress = /^pdf:([0-9a-f]{64})$/;

/** The address of a PDF in the app, from the SHA-256 of the file. The same file always has the same one. */
export const pdfAddressOf = (sha256: string) => `pdf:${sha256.toLowerCase()}`;
/** The SHA-256 of a PDF in the app, or null for a web address. */
export const pdfIn = (url: string): string | null => pdfAddress.exec(url)?.[1] ?? null;

export const siteOf = (url: string) => (pdfIn(url) ? 'PDF' : new URL(url).hostname.replace(/^(www|m)\./, ''));

/** Which video a YouTube address is about. Null for any other page, a channel or a playlist without a video. */
export function youtubeVideoIn(url: string): string | null {
  if (pdfIn(url)) return null;
  const { pathname, searchParams } = new URL(url);
  const site = siteOf(url);
  const [first, second] = pathname.split('/').filter(Boolean);
  const id =
    site === 'youtu.be'
      ? first
      : site === 'youtube.com' || site === 'music.youtube.com' || site === 'youtube-nocookie.com'
        ? first === 'watch'
          ? searchParams.get('v')
          : ['shorts', 'live', 'embed'].includes(first)
            ? second
            : null
        : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
