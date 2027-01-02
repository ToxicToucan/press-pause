/**
 * What the browser and the Windows app use in place of guide-files.ts. On a PC the files lie beside the journal,
 * in desktop/app/src/guides.rs. The browser preview has only the browser's own private folder.
 */

import { getDocumentAsync } from 'expo-document-picker';

import { desktop } from '@/config/desktop';
import { ValidationError } from '@/domain/basics/errors';
import { pdfAddressOf, pdfIn } from '@/domain/journal/link-address';
import { noAnswer, notPdf, notPdfThere, startsLikePdf, titleOfFile } from '@/domain/files/pdf';

import { drawPage, openPdf } from './pdf-reader.web';

const folder = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle('guides', { create: true });

/** Keeps a PDF, named after what is in it. The same file picked twice is then kept once. */
async function keep(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!startsLikePdf(bytes)) throw new ValidationError(notPdf);
  if (desktop) return pdfAddressOf(await desktop.give<string>('guide_keep', 'guide.pdf', bytes));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  // The file only takes its place once all of it is written.
  const writer = await (
    await (await folder()).getFileHandle(`${sha256}.pdf`, { create: true })
  ).createWritable();
  await writer.write(bytes);
  await writer.close();
  return pdfAddressOf(sha256);
}

export const addPdf = async (from: string): Promise<string> => keep(await (await fetch(from)).blob());

export async function pickPdf(): Promise<{ url: string; name: string } | null> {
  const picked = await getDocumentAsync({ type: 'application/pdf', base64: false });
  const file = picked.canceled ? undefined : picked.assets[0].file;
  return file ? { url: await keep(file), name: titleOfFile(file.name) } : null;
}

/**
 * Gets a PDF by its link and keeps it. The Windows app asks the site itself. A browser only may when the site
 * allows it, and most don't.
 */
export async function fetchPdf(
  address: string,
  signal: AbortSignal,
  _onBytes: (bytes: number) => void,
): Promise<string | null> {
  let url: string | null;
  try {
    if (desktop) {
      const sha256 = await desktop.ask<string>('guide_fetch', { url: address });
      url = sha256 ? pdfAddressOf(sha256) : null;
    } else {
      const answer = await fetch(address, { signal });
      const file = answer.ok && (await answer.blob());
      url =
        file && startsLikePdf(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
          ? await keep(file)
          : null;
    }
  } catch {
    if (signal.aborted) return null;
    throw new ValidationError(noAnswer);
  }
  if (signal.aborted) return null;
  if (!url) throw new ValidationError(notPdfThere);
  return url;
}

/** The PDF behind one of the app's own addresses, or null when it isn't on this computer. */
const read = async (url: string): Promise<BlobPart | null> => {
  const sha256 = pdfIn(url);
  if (!sha256) return null;
  try {
    if (desktop) return await desktop.ask<ArrayBuffer>('guide_read', { sha256 });
    const file = await (await (await folder()).getFileHandle(`${sha256}.pdf`)).getFile();
    return file.size > 0 ? file : null;
  } catch {
    return null;
  }
};

const shown = new Map<string, string>();
/**
 * An address at which the page can show the PDF. It is made once and used again, since each one holds the
 * whole file in memory.
 */
export async function findPdf(url: string): Promise<string | null> {
  const before = shown.get(url);
  if (before) return before;
  const file = await read(url);
  if (!file) return null;
  const address = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
  shown.set(url, address);
  return address;
}

const coverWidth = 480;
const covers = new Map<string, Promise<string | null>>();
/** A picture of the first page, to show in the list of guides. */
async function drawCover(url: string): Promise<string | null> {
  const file = await findPdf(url);
  if (!file) return null;
  const pdf = await openPdf(file);
  try {
    const canvas = document.createElement('canvas');
    await drawPage(await pdf.getPage(1), canvas, coverWidth);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    void pdf.loadingTask.destroy();
  }
}
/** A picture of its first page, drawn once while the app is open. */
export function coverOfPdf(url: string): Promise<string | null> {
  const drawn = covers.get(url) ?? drawCover(url);
  covers.set(url, drawn);
  // One that didn't work, such as for a file that is still missing, is tried again next time.
  drawn.then(
    (cover) => cover ?? covers.delete(url),
    () => covers.delete(url),
  );
  return drawn;
}

/** Saves a copy where the player says. */
export async function sharePdf(url: string, name: string): Promise<void> {
  const title = `${name.replace(/[/\\:*?"<>|]+/g, ' ').trim() || 'Guide'}.pdf`;
  if (desktop) {
    const file = await desktop.ask<ArrayBuffer>('guide_read', { sha256: pdfIn(url) });
    await desktop.give<boolean>('save_file', title, new Uint8Array(file));
    return;
  }
  const address = await findPdf(url);
  if (!address) return;
  const link = document.createElement('a');
  link.href = address;
  link.download = title;
  link.click();
}

/** Removes files for good, and lets go of what was in memory for them. */
export async function dropPdfs(sha256s: readonly string[]): Promise<void> {
  for (const sha256 of sha256s) {
    if (desktop) await desktop.ask('guide_drop', { sha256 });
    else await (await folder()).removeEntry(`${sha256}.pdf`).catch(() => undefined);
    const url = pdfAddressOf(sha256);
    const address = shown.get(url);
    if (address) URL.revokeObjectURL(address);
    shown.delete(url);
    covers.delete(url);
  }
}

/** The Windows app prints the website that is open. A browser can't look into the website of someone else. */
export const canSaveSites = desktop !== undefined;
export async function saveSite(_address: string, _title: string): Promise<string> {
  if (!desktop) throw new Error('Not in a browser.');
  return pdfAddressOf(await desktop.ask<string>('site_save'));
}
