/**
 * Keeps a folder of files the same as the journal's pages, in both directions. It knows files and
 * marks, and vault.ts tells it what is in them.
 */

import type { ObsidianExport } from './obsidian';

/** A folder in the vault. Paths start inside it and use forward slashes. */
export interface Disk {
  /** Null when there is no such file. */
  read(path: string): Promise<string | null>;
  size(path: string): Promise<number | null>;
  /** Makes the folders it needs. */
  write(path: string, text: string): Promise<void>;
  writePicture(path: string, base64: string): Promise<void>;
  /** Takes a file away, and the folders that are empty without it. */
  remove(path: string): Promise<void>;
}

/** What the last export wrote. Obsidian doesn't show files with a dot in front. */
export const recordFile = '.journal-export.json';
const version = 1;

/** What a page is called that was changed in both. */
export async function copyName(path: string, disk: Pick<Disk, 'size'>): Promise<string> {
  const name = path.replace(/\.md$/, '');
  let copy = `${name} (my changes).md`;
  for (let count = 2; (await disk.size(copy)) !== null; count++) copy = `${name} (my changes ${count}).md`;
  return copy;
}
export const isCopy = (path: string) => /\(my changes(?: \d+)?\)\.md$/.test(path);

/** Fingerprints of what we wrote at each path. Two while an export is under way. */
type Written = Map<string, string[]>;

/** The file sits in the player's vault, so a path that leads out of the folder is ignored. */
const staysInside = (path: string) =>
  path !== '' && !path.startsWith('/') && !path.split(/[\\/]/).some((part) => part === '..' || part === '');

/**
 * What was written to the folder last time, as the settings keep it. When it can't be read, the app
 * compares everything again, which is slower and loses nothing.
 */
export function toWritten(saved: string | null): Written {
  try {
    const file = JSON.parse(saved ?? '{}') as { files?: unknown };
    if (typeof file.files !== 'object' || file.files === null) return new Map();
    return new Map(
      Object.entries(file.files).filter(
        (item): item is [string, string[]] =>
          staysInside(item[0]) && Array.isArray(item[1]) && item[1].every((mark) => typeof mark === 'string'),
      ),
    );
  } catch {
    return new Map();
  }
}

const fromWritten = (written: Written) =>
  `${JSON.stringify({ version, files: Object.fromEntries([...written].sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1)}\n`;

const sizeOf = (base64: string) =>
  Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
const pictureMark = (id: string, bytes: number) => `picture:${id}:${bytes}`;

export type SyncTools = {
  digest: (text: string) => Promise<string>;
  /** A JPEG or a drawing's SVG in base64, or null when it is gone. */
  findPicture: (id: string) => Promise<string | null>;
};

type SyncResult = {
  written: number;
  /** Changed in the vault and not in the journal, so they stayed as they were. */
  kept: number;
  /** Changed in both. The player's version is next to the new one. */
  copied: number;
};

/** What a ZIP needs so that a later export into the same folder knows its own files. */
export async function recordOf({ notes }: ObsidianExport, { digest }: Pick<SyncTools, 'digest'>) {
  const written: Written = new Map();
  for (const { path, text } of notes) written.set(path, [await digest(text)]);
  return fromWritten(written);
}

/**
 * Brings the folder up to date. Only files that are still exactly as we wrote them are
 * replaced or removed, so nothing the player wrote in the vault is ever lost.
 */
export async function syncFolder(
  { notes, pictures }: ObsidianExport,
  disk: Disk,
  { digest, findPicture }: SyncTools,
): Promise<SyncResult> {
  const saved = await disk.read(recordFile);
  const before = toWritten(saved);
  const after: Written = new Map();
  for (const { path, text } of notes) after.set(path, [await digest(text)]);
  // Written first, so files from an export that was cut short are known as ours too.
  const either: Written = new Map(before);
  for (const [path, marks] of after) either.set(path, [...new Set([...(before.get(path) ?? []), ...marks])]);
  // A cloud drive would send even the same words again.
  if (fromWritten(either) !== saved) await disk.write(recordFile, fromWritten(either));

  const result: SyncResult = { written: 0, kept: 0, copied: 0 };
  for (const { path, text } of notes) {
    const found = await disk.read(path);
    const [mark] = after.get(path)!;
    if (found === text) continue;
    if (found !== null && !before.get(path)?.includes(await digest(found))) {
      if (before.get(path)?.includes(mark)) {
        result.kept++;
        continue;
      }
      await disk.write(await copyName(path, disk), found);
      result.copied++;
    }
    await disk.write(path, text);
    result.written++;
  }

  for (const { path, pictureId } of pictures) {
    const known = before.get(path);
    // A picture never changes, so one that is there already stays, drawn on or not.
    if ((await disk.size(path)) !== null) {
      if (known) after.set(path, known);
      continue;
    }
    const data = await findPicture(pictureId);
    if (data === null) continue;
    await disk.writePicture(path, data);
    after.set(path, [pictureMark(pictureId, sizeOf(data))]);
    result.written++;
  }

  const expected = new Set([...notes, ...pictures].map(({ path }) => path.toLowerCase()));
  for (const [path, marks] of before) {
    // An iPhone sees "Mill.md" and "mill.md" as one file, so a change of case isn't a leftover.
    if (expected.has(path.toLowerCase())) continue;
    if (path.endsWith('.md')) {
      const found = await disk.read(path);
      if (found === null) continue;
      if (!marks.includes(await digest(found))) {
        result.kept++;
        continue;
      }
    } else {
      const bytes = await disk.size(path);
      if (bytes === null) continue;
      if (!marks.some((mark) => mark.endsWith(`:${bytes}`))) {
        result.kept++;
        continue;
      }
    }
    await disk.remove(path);
  }
  if (fromWritten(after) !== fromWritten(either)) await disk.write(recordFile, fromWritten(after));
  return result;
}
