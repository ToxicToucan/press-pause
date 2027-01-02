/** What can be told about a PDF without opening it. */

export const notPdf = 'That file isn’t a PDF.';
export const notPdfThere = 'There is no PDF behind that link. It can still be added as a website.';
export const noAnswer = 'The PDF didn’t come. Check your connection and the link, then try again.';

/** Some have a few other bytes in front, which PDF readers allow. */
export function startsLikePdf(bytes: Uint8Array): boolean {
  return String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-');
}

/** Whether a link most likely leads to a PDF, by the end of its address. The file itself has the last word. */
export function looksLikePdf(address: string): boolean {
  try {
    const { protocol, pathname } = new URL(address);
    return /^https?:$/.test(protocol) && /\.pdf$/i.test(decodeURIComponent(pathname));
  } catch {
    return false;
  }
}

/** The name of the file at the end of an address, as a name for the guide. */
export function titleOfAddress(address: string): string {
  const last = new URL(address).pathname.split('/').pop() ?? '';
  try {
    return titleOfFile(decodeURIComponent(last));
  } catch {
    return titleOfFile(last);
  }
}

/** A name for the page of a game, from the name of a file. Underlines are mostly there instead of spaces. */
export const titleOfFile = (name: string): string =>
  Array.from(
    name
      .replace(/\.pdf$/i, '')
      .replace(/_+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, 100)
    .join('');
