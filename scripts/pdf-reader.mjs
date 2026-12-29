/**
 * Puts the parts of the PDF reader that load by themselves where the browser and the Windows app find them:
 * the part that works beside the page, and what reads scanned pages. The iPhone has a reader of its own, and
 * nothing in `public` goes into its app. Runs after every install.
 */
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', 'pdfjs-dist');
const to = join(root, 'public', 'pdf');
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(join(from, 'build', 'pdf.worker.min.mjs'), join(to, 'worker.mjs'));
for (const name of ['openjpeg.wasm', 'jbig2.wasm', 'qcms_bg.wasm']) {
  cpSync(join(from, 'wasm', name), join(to, name));
}
