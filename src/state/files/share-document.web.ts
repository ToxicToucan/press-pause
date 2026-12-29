/** What a PC and the browser preview use in place of share-document.ts. The bundler picks it because of `.web` in its name. */

import {
  toHtml,
  toMarkdownFile,
  toTextFile,
  type DocumentKind,
  type SharedDocument,
} from '@/domain/writing/document';

import { saveFile } from './save-file';

/** Saves the file. For a PDF it opens the browser's own way to print one. */
export async function shareDocument(shared: SharedDocument, kind: DocumentKind): Promise<void> {
  if (kind === 'pdf') {
    const frame = document.createElement('iframe');
    frame.style.display = 'none';
    frame.srcdoc = toHtml(shared);
    frame.onload = () => frame.contentWindow?.print();
    document.body.append(frame);
    return;
  }
  const text = kind === 'md' ? toMarkdownFile(shared) : toTextFile(shared);
  await saveFile(`${shared.name}.${kind}`, kind === 'md' ? 'text/markdown' : 'text/plain', [text]);
}
