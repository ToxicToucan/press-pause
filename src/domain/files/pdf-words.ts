/** Finds words on the page of a PDF, which only knows of pieces of text and where each one lies. */

/** A piece of text on the page. Everything is a part of the page, from 0 to 1, from the top left. */
export type PdfPiece = { text: string; x: number; y: number; width: number; height: number };
export type PdfSpot = Omit<PdfPiece, 'text'>;

/** Where the words are, one list of spots for each time, because a line can end in the middle of them. */
export function findOnPage(pieces: readonly PdfPiece[], words: string): PdfSpot[][] {
  const wanted = words.toLowerCase().replace(/\s+/g, '');
  if (!wanted) return [];
  // Spaces are often missing or doubled in a PDF, so they don't count.
  let all = '';
  const from: { piece: number; at: number }[] = [];
  pieces.forEach(({ text }, piece) => {
    Array.from({ length: text.length }, (_, at) => {
      const letter = text[at].toLowerCase();
      // Some letters become two when they are made small, and then the places would slip.
      if (/\s/.test(letter) || letter.length !== 1) return;
      all += letter;
      from.push({ piece, at });
    });
  });
  const found: PdfSpot[][] = [];
  for (let start = all.indexOf(wanted); start >= 0; start = all.indexOf(wanted, start + wanted.length)) {
    const spots: PdfSpot[] = [];
    for (let index = start; index < start + wanted.length;) {
      const { piece, at } = from[index];
      let end = at;
      for (; index < start + wanted.length && from[index].piece === piece; index++) end = from[index].at;
      const { text, x, y, width, height } = pieces[piece];
      const letter = width / text.length;
      spots.push({ x: x + letter * at, y, width: letter * (end - at + 1), height });
    }
    found.push(spots);
  }
  return found;
}
