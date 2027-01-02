/**
 * The PDFs of manuals and guides in a large backup. They are files beside the journal, so a backup only has
 * them when the player wants that. Each goes in and comes out in pieces, because one can be larger than the
 * memory an app gets.
 */

import { pdfIn } from '@/domain/journal/link-address';

import type { Row } from './backup-check';

/** The PDFs on this device, each named by its SHA-256. */
export type PdfFiles = {
  /** How many bytes it has. Null when it isn't on this device. */
  size: (sha256: string) => number | null;
  /** Gives the whole file to `take`, piece by piece. */
  read: (sha256: string, take: (piece: Uint8Array) => Promise<void>) => Promise<void>;
  /** Makes the file from what `write` puts in it. Throws, and leaves nothing, when it isn't the file of that name. */
  add: (sha256: string, write: (put: (piece: Uint8Array) => Promise<void>) => Promise<void>) => Promise<void>;
  drop: (sha256s: readonly string[]) => Promise<void>;
  digest: (piece: Uint8Array) => Promise<string>;
};

/** What the text of a backup says about a PDF in it: a SHA-256 for each piece, in order. */
export type PackedPdf = { sha256: string; size: number; pieces: string[] };

/**
 * A piece is a row in the same table as the pictures, under this name. An older version of the app then
 * says that the backup is from a newer one, and not that it is damaged.
 */
export const pieceName = (sha256: string, index: number) => `pdf:${sha256}/${index}`;

const isHash = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

/** Null when it isn't a list this app could have written. */
export function toPackedPdfs(found: unknown): PackedPdf[] | null {
  if (!Array.isArray(found)) return null;
  const isPdf = (one: unknown): one is PackedPdf => {
    const { sha256, size, pieces } = (one ?? {}) as Record<string, unknown>;
    return isHash(sha256) && Number.isSafeInteger(size) && Array.isArray(pieces) && pieces.every(isHash);
  };
  if (!found.every(isPdf)) return null;
  return new Set(found.map(({ sha256 }) => sha256)).size === found.length ? found : null;
}

/** The PDFs these links point at, each once. Also those of links in Deleted, which can still come back. */
export const pdfsOf = (links: readonly Row[]): string[] => [
  ...new Set(links.flatMap(({ url }) => pdfIn(String(url)) ?? [])),
];
