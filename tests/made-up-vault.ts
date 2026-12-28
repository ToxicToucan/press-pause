import { posix } from 'node:path';

import { recordFile } from '@/storage/folder-sync';
import type { Journal } from '@/storage/journal';
import { keepInVault, type VaultDisk, type VaultTools } from '@/storage/vault';

import { digest } from './helpers';

/** A vault with a clock, and what Obsidian and a cloud drive do to it. */
export function makeVault(journal: () => Journal) {
  const files = new Map<string, { text: string; at: number }>();
  let clock = 0;
  const vault = {
    files,
    waiting: [] as string[],
    reads: 0,
    writes: [] as string[],
    names: () => [...files.keys()].filter((name) => name.endsWith('.md')).sort(),
    /** The path of the one file with this name. */
    at: (name: string) => {
      const found = [...files.keys()].filter((one) => posix.basename(one) === `${name}.md`);
      expect([name, found.length]).toEqual([name, 1]);
      return found[0];
    },
    read: (name: string) => files.get(vault.at(name))!.text,
    put: (at: string, text: string) => files.set(at, { text, at: ++clock }),
    change: (name: string, before: string, after: string) => {
      const at = vault.at(name);
      const { text } = files.get(at)!;
      expect(text).toContain(before);
      vault.put(at, text.replace(before, after));
    },
    move: (from: string, to: string) => {
      files.set(to, files.get(from)!);
      files.delete(from);
    },
  };
  const disk: VaultDisk = {
    list: async () => ({
      files: [...files].map(([name, { text, at }]) => ({ path: name, size: text.length, modified: at })),
      waiting: vault.waiting,
    }),
    read: async (name) => {
      if (name !== recordFile) vault.reads++;
      return files.get(name)?.text ?? null;
    },
    size: async (name) => files.get(name)?.text.length ?? null,
    write: async (name, text) => {
      vault.writes.push(name);
      vault.put(name, text);
    },
    writePicture: async (name, data) => void vault.put(name, Buffer.from(data, 'base64').toString('latin1')),
    remove: async (name) => void files.delete(name),
  };
  const sync = (more: Pick<VaultTools, 'isOpen' | 'startsOver'> = {}) =>
    keepInVault(
      journal(),
      disk,
      { ...more, digest, findPicture: async (id) => (await journal().games.findPhoto(id))?.data ?? null },
      'Press Pause',
    );
  return Object.assign(vault, { vault, disk, sync });
}
