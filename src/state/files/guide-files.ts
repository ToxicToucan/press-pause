/** The PDFs of manuals and guides. They are files beside the journal, named by what is in them. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { ValidationError } from '@/domain/basics/errors';
import { fileName } from '@/domain/games/game';
import { pdfAddressOf, pdfIn } from '@/domain/journal/link-address';
import { noAnswer, notPdf, notPdfThere, startsLikePdf, titleOfFile } from '@/domain/files/pdf';

import { dropSoon, placeToShare } from './shared-file';

declare class PdfPages extends NativeModule {
  /** Draws the first page as a small picture. */
  cover(file: string, to: string): Promise<void>;
  /** Writes the website that is open under this address as a PDF. */
  savePage(address: string, title: string, to: string): Promise<void>;
}
/** From modules/pdf-pages. Null where the app was built without it, such as Expo Go. */
const pages = requireOptionalNativeModule<PdfPages>('PdfPages');

const folder = () => new Directory(Paths.document, 'guides');
const fileOf = (sha256: string) => new File(folder(), `${sha256}.pdf`);

/** Copies a PDF into the app and gives its address for a link. The same file twice is kept once. */
export async function addPdf(from: string): Promise<string> {
  const file = new File(from);
  const handle = file.open(FileMode.ReadOnly);
  const start = await handle.readBytes(1024);
  await handle.close();
  if (!startsLikePdf(start)) throw new ValidationError(notPdf);
  const sha256 = (await file.digest('SHA-256')).toLowerCase();
  const kept = fileOf(sha256);
  if (!kept.exists) {
    folder().create({ intermediates: true, idempotent: true });
    // Under another name first, so half a file never counts as the whole one.
    const half = new File(folder(), `${sha256}.part`);
    if (half.exists) half.delete();
    await file.copy(half);
    half.rename(`${sha256}.pdf`);
  }
  return pdfAddressOf(sha256);
}

/** Whether this build of the app can make a PDF of a website. */
export const canSaveSites = pages !== null;

/** Makes a PDF of the website that is open, keeps it like any other and gives its address for a link. */
export async function saveSite(address: string, title: string): Promise<string> {
  if (!pages) throw new ValidationError('This build of the app can’t save websites.');
  const file = new File(Paths.cache, `site-${Date.now()}.pdf`);
  try {
    await pages.savePage(address, title, file.uri);
    return await addPdf(file.uri);
  } finally {
    if (file.exists) file.delete();
  }
}

/** Null when the player closes the picker. */
export async function pickPdf(): Promise<{ url: string; name: string } | null> {
  // Any type, because some cloud drives forget what a file is.
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const [{ uri, name }] = picked.assets;
  try {
    return { url: await addPdf(uri), name: titleOfFile(name) };
  } finally {
    const copy = new File(uri);
    if (copy.exists) copy.delete();
  }
}

/** Gets a PDF by its link and keeps it. `onBytes` hears how much of it is there. Null when it was stopped. */
export async function fetchPdf(
  address: string,
  signal: AbortSignal,
  onBytes: (bytes: number) => void,
): Promise<string | null> {
  const file = new File(Paths.cache, `guide-${Date.now()}.pdf`);
  try {
    await File.downloadFileAsync(address, file, {
      signal,
      onProgress: ({ bytesWritten }) => onBytes(bytesWritten),
    });
    return signal.aborted ? null : await addPdf(file.uri);
  } catch (error) {
    if (signal.aborted) return null;
    if (error instanceof ValidationError) throw new ValidationError(notPdfThere);
    throw new ValidationError(noAnswer);
  } finally {
    if (file.exists) file.delete();
  }
}

/** Where the file of a link is. Null when it isn't on this phone, such as after bringing back a backup. */
export async function findPdf(url: string): Promise<string | null> {
  const sha256 = pdfIn(url);
  const file = sha256 && fileOf(sha256);
  return file && file.exists ? file.uri : null;
}

/** A picture of its first page, or null where there can't be one. */
export async function coverOfPdf(url: string): Promise<string | null> {
  const [sha256, file] = [pdfIn(url), await findPdf(url)];
  if (!pages || !sha256 || !file) return null;
  const picture = new File(Paths.cache, `${sha256}.jpg`);
  if (!picture.exists) await pages.cover(file, picture.uri);
  return picture.exists ? picture.uri : null;
}

/** Opens the share sheet with the PDF, under a name that says what it is. */
export async function sharePdf(url: string, name: string): Promise<void> {
  const from = await findPdf(url);
  if (!from) return;
  const copy = placeToShare(`${fileName(name, 'Guide')}.pdf`);
  await new File(from).copy(copy);
  try {
    await shareAsync(copy.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  } finally {
    dropSoon(copy);
  }
}

/** Deletes the files of PDFs that nothing in the journal points at any more. */
export async function dropPdfs(sha256s: readonly string[]): Promise<void> {
  for (const sha256 of sha256s) {
    for (const file of [fileOf(sha256), new File(Paths.cache, `${sha256}.jpg`)]) {
      if (file.exists) file.delete();
    }
  }
}
