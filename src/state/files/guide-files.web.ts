/** What the browser and the Windows app use in place of guide-files.ts: the browser's own private folder. */

import { getDocumentAsync } from 'expo-document-picker';

import { ValidationError } from '@/domain/basics/errors';
import { pdfAddressOf, pdfIn } from '@/domain/journal/link-address';
import { notPdf, startsLikePdf, titleOfFile } from '@/domain/files/pdf';

const folder = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle('guides', { create: true });

async function keep(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!startsLikePdf(bytes)) throw new ValidationError(notPdf);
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

const read = async (url: string): Promise<File | null> => {
  try {
    const file = await (await (await folder()).getFileHandle(`${pdfIn(url)}.pdf`)).getFile();
    return file.size > 0 ? file : null;
  } catch {
    return null;
  }
};

const shown = new Map<string, string>();
export async function findPdf(url: string): Promise<string | null> {
  const before = shown.get(url);
  if (before) return before;
  const file = await read(url);
  if (!file) return null;
  const address = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
  shown.set(url, address);
  return address;
}

export const coverOfPdf = async (_url: string): Promise<string | null> => null;

export async function sharePdf(url: string, name: string): Promise<void> {
  const address = await findPdf(url);
  if (!address) return;
  const link = document.createElement('a');
  link.href = address;
  link.download = `${name}.pdf`;
  link.click();
}

export async function dropPdfs(sha256s: readonly string[]): Promise<void> {
  for (const sha256 of sha256s) {
    await (await folder()).removeEntry(`${sha256}.pdf`).catch(() => undefined);
    shown.delete(pdfAddressOf(sha256));
  }
}

/** A browser can't look into the website of someone else, so there it can't be saved. */
export const canSaveSites = false;
export async function saveSite(_address: string, _title: string): Promise<string> {
  throw new Error('Not in a browser.');
}
