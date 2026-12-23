import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { RecordTools } from '@/storage/games';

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
