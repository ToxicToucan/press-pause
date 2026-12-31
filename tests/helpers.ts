import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { SafetyCopies } from '@/storage/backup';
import type { RecordTools } from '@/storage/record-tools';

/** A fresh folder per test, removed afterwards. */
export function useTemporaryJournalPath(): () => string {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'journal-test-'));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  return () => join(folder, 'journal.db');
}

export const digest = async (text: string) => createHash('sha256').update(text).digest('hex');

/** Each call moves one minute forward, so ordering is predictable. */
export function fakeTools(prefix = 'id'): RecordTools {
  let count = 0;
  let minute = 0;
  return {
    now: () => new Date(Date.UTC(2026, 0, 1, 12, minute++)),
    newId: () => `${prefix}-${++count}`,
    digest,
  };
}

/**
 * The copies a restore keeps, as real files in the folder of a journal. `promote` takes the earlier one
 * away first, as iOS does. `stop` throws at a step, as when the phone is full or the app is closed.
 */
export function safetyFiles(journalPath: string) {
  const at = (name: string) => join(dirname(journalPath), name);
  const kept = at('before-restore.json');
  let count = 0;
  const files = {
    stop: null as 'write' | 'promote' | 'move' | null,
    read: () => (existsSync(kept) ? readFileSync(kept, 'utf8') : null),
    copies: {
      stage: async (text) => {
        if (files.stop === 'write') throw new Error('disk full');
        const name = `before-restore.${Date.now()}-${++count}.json`;
        writeFileSync(at(name), text);
        return name;
      },
      staged: () =>
        readdirSync(dirname(journalPath)).filter((name) => /^before-restore\.[\w-]+\.json$/.test(name)),
      promote: async (name) => {
        if (files.stop === 'promote') throw new Error('stopped');
        rmSync(kept, { force: true });
        if (files.stop === 'move') throw new Error('stopped');
        renameSync(at(name), kept);
      },
      drop: (name) => rmSync(at(name), { force: true }),
    } satisfies SafetyCopies as SafetyCopies,
  };
  return files;
}
