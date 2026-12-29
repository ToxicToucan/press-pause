/** Makes a PDF, text or Markdown file from what the player wrote, and opens the share sheet. */

import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

import {
  toHtml,
  toMarkdownFile,
  toTextFile,
  type DocumentKind,
  type SharedDocument,
} from '@/domain/writing/document';

import { dropSoon } from './shared-file';

const types = {
  pdf: { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' },
  txt: { mimeType: 'text/plain', UTI: 'public.plain-text' },
  md: { mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown' },
};

/** In points, 72 to an inch. The page is US Letter. */
const margin = 54;

/** Writes the file that is shared. */
async function writeFile(document: SharedDocument, kind: DocumentKind): Promise<File> {
  const file = new File(Paths.cache, `${document.name}.${kind}`);
  if (file.exists) file.delete();
  if (kind === 'pdf') {
    // iOS prints it on the phone, under a name that says nothing.
    const { uri } = await printToFileAsync({
      html: toHtml(document),
      margins: { top: margin, bottom: margin, left: margin, right: margin },
    });
    await new File(uri).move(file);
    // Moving can change where the first one points, so the name is asked for again.
    return new File(Paths.cache, `${document.name}.${kind}`);
  }
  await file.write(kind === 'md' ? toMarkdownFile(document) : toTextFile(document));
  return file;
}

/** Makes the file and opens the share sheet. Nothing is sent before the player picks where. */
export async function shareDocument(document: SharedDocument, kind: DocumentKind): Promise<void> {
  const file = await writeFile(document, kind);
  try {
    await shareAsync(file.uri, types[kind]);
  } finally {
    dropSoon(file);
  }
}
