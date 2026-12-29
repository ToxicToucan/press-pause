import {
  toHtml,
  toMarkdownFile,
  toTextFile,
  type DocumentKind,
  type SharedDocument,
} from '@/domain/writing/document';

/** The browser preview downloads the file. For a PDF it opens the browser's own way to print one. */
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
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: kind === 'md' ? 'text/markdown' : 'text/plain' }));
  link.download = `${shared.name}.${kind}`;
  link.click();
  URL.revokeObjectURL(link.href);
}
