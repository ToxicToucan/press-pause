/** Reads PDFs in the browser and the Windows app, with pdf.js. The iPhone has a reader of its own. */

import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export type { PDFDocumentProxy, PDFPageProxy };

/** scripts/pdf-reader.mjs puts these here. */
const parts = '/pdf/';

/** Loaded with the first PDF, so nobody else waits for it. Let go of it with `loadingTask.destroy()`. */
export async function openPdf(file: string): Promise<PDFDocumentProxy> {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = `${parts}worker.mjs`;
  return getDocument({ url: file, wasmUrl: parts, enableXfa: false }).promise;
}

/** Draws a page this many dots wide. `stopped` ends it early. */
export async function drawPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  width: number,
  stopped?: AbortSignal,
) {
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const work = page.render({ canvas, viewport });
  const stop = () => work.cancel();
  stopped?.addEventListener('abort', stop);
  try {
    await work.promise;
  } finally {
    stopped?.removeEventListener('abort', stop);
  }
}
