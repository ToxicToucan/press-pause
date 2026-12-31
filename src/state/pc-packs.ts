/**
 * What the Windows app downloads: voices, and what types up speech. The program gets the files and checks them,
 * in desktop/app/src/packs.rs. This keeps track of how far they are.
 */

import { Listeners } from '@/domain/basics/listeners';
import { desktop } from '@/config/desktop';

import type { PackState } from './pack-state';

type PackFile = { path: string; url: string; bytes: number; sha256: string };

/** Something to download, under a name that changes with its files. */
export type PcPack = ReturnType<typeof pcPack>;

/**
 * Something large that the PC app only fetches when it is wanted, such as a voice. This looks after one of
 * them: is it there, get it, stop, and remove it.
 */
export function pcPack(name: string, files: PackFile[]) {
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const listeners = new Listeners();
  let state: PackState = { kind: 'absent' };
  /** Changes with each start and stop, so a late answer of an old download doesn't count. */
  let turn = 0;
  const set = (next: PackState) => {
    state = next;
    listeners.tell();
  };
  desktop?.ask<boolean>('pack_has', { name, files }).then(
    (isThere) => isThere && turn === 0 && set({ kind: 'ready' }),
    () => undefined,
  );
  return {
    name,
    bytes,
    state: () => state,
    subscribe: listeners.add,
    /** True once it is there. False when it was stopped or something went wrong. */
    async get(): Promise<boolean> {
      if (state.kind === 'ready') return true;
      if (state.kind === 'loading') return false;
      const mine = ++turn;
      set({ kind: 'loading', fraction: 0 });
      const stop = desktop!.hear<{ name: string; bytes: number }>('pack', (news) => {
        if (news.name === name && mine === turn) set({ kind: 'loading', fraction: news.bytes / bytes });
      });
      try {
        const isThere = await desktop!.ask<boolean>('pack_fetch', { name, files });
        if (mine === turn) set({ kind: isThere ? 'ready' : 'absent' });
        return isThere && mine === turn;
      } catch (error) {
        console.warn('A download:', String(error));
        if (mine === turn) set({ kind: 'failed', at: 'download', reason: String(error) });
        return false;
      } finally {
        stop();
      }
    },
    /** What arrived whole is kept, for the next time. */
    stop() {
      turn += 1;
      set({ kind: 'absent' });
      void desktop!.ask('pack_stop', { name });
    },
    remove() {
      turn += 1;
      set({ kind: 'absent' });
      desktop!
        .ask('pack_drop', { name })
        .catch((error) => console.warn('Removing a download:', String(error)));
    },
  };
}
