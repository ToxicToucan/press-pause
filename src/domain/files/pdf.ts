/** What can be told about a PDF without opening it. */

export const notPdf = 'That file isn’t a PDF.';

/** Some have a few other bytes in front, which PDF readers allow. */
export function startsLikePdf(bytes: Uint8Array): boolean {
  return String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-');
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
