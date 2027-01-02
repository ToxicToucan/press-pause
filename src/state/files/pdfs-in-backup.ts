/** Reads the PDFs of manuals and guides for a backup, and puts them back. The files themselves are in guide-files.ts. */

import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { File, FileMode } from 'expo-file-system';

import type { PdfFiles } from '@/storage/backup-pdfs';

import { dropPdfs, fileOf, folder } from './guide-files';

/** Small enough to hold a few at once, and large enough that a manual of 100 MB is only a hundred of them. */
const pieceSize = 1024 * 1024;

const toHex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');

export const pdfsInBackup: PdfFiles | null = {
  size: (sha256) => {
    const file = fileOf(sha256);
    return file.exists ? (file.size ?? 0) : null;
  },
  read: async (sha256, take) => {
    const handle = fileOf(sha256).open(FileMode.ReadOnly);
    try {
      for (;;) {
        const piece = await handle.readBytes(pieceSize);
        if (piece.length === 0) return;
        await take(piece);
      }
    } finally {
      handle.close();
    }
  },
  add: async (sha256, write) => {
    folder().create({ intermediates: true, idempotent: true });
    // Under another name first, so half a file never counts as the whole one.
    const half = new File(folder(), `${sha256}.part`);
    if (half.exists) half.delete();
    half.create();
    try {
      const handle = half.open(FileMode.WriteOnly);
      try {
        await write((piece) => handle.writeBytes(piece));
      } finally {
        handle.close();
      }
      // A full phone can cut a file short without a word.
      if ((await half.digest('SHA-256')).toLowerCase() !== sha256) throw new Error('The PDF isn’t whole.');
      half.rename(`${sha256}.pdf`);
    } catch (error) {
      if (half.exists) half.delete();
      throw error;
    }
  },
  drop: dropPdfs,
  digest: async (piece) =>
    toHex(await digest(CryptoDigestAlgorithm.SHA256, piece as Uint8Array<ArrayBuffer>)),
};
