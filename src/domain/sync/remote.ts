/** What a device can ask of the place where the synced journal is kept. Another place only needs these. */

import type { Body } from './merge';

/** One record as it travels. Without a body it was deleted for good. */
export type SyncRecord<Table extends string = string> = { table: Table; key: string; body: Body | null };
/** `base` is the server's number for the version this change was made to. */
export type Outgoing<Table extends string = string> = SyncRecord<Table> & { base: number };
export type Incoming<Table extends string = string> = SyncRecord<Table> & { seq: number };

export type SyncProblem =
  /** No internet, or the server doesn't answer. */
  | 'offline'
  /** The synced copy was deleted, or the code doesn't open it. */
  | 'noAccess'
  /** There is no room for more. */
  | 'full'
  /** Enough for today. */
  | 'later'
  /** Another device has a newer version of the app. */
  | 'oldApp';

export class SyncTrouble extends Error {
  constructor(readonly problem: SyncProblem) {
    super(`Sync: ${problem}`);
  }
}

export type Remote = {
  /** Everything after this number, as pages. */
  since(seq: number): Promise<{ records: Incoming[]; head: number; more: boolean }>;
  /** Saves as many as fit. `sent` says how many of these were tried, and `saved` which of them stuck. */
  save(changes: Outgoing[]): Promise<{ sent: number; saved: Incoming[]; before: number }>;
  putPicture(id: string, data: string): Promise<void>;
  /** Null when it isn't there yet. */
  getPicture(id: string): Promise<string | null>;
  dropPicture(id: string): Promise<void>;
};
