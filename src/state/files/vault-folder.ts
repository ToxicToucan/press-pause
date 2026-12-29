/** The Obsidian folder on the phone. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';

import type { VaultFile } from '@/storage/vault';

type OpenedFolder = {
  isOpen: boolean;
  /** What the picked folder is called. */
  name?: string;
  /** Obsidian has used it as a vault before. */
  isVault?: boolean;
};

declare class VaultFolder extends NativeModule {
  /** Blocked means that iOS kept the folder to itself, as it does for some sideloaded apps. */
  pick(): Promise<'picked' | 'cancelled' | 'blocked'>;
  /** Null when no folder was picked on this phone. */
  open(name: string, recordFile: string): Promise<OpenedFolder | null>;
  forget(): Promise<void>;
  list(): Promise<{ files: VaultFile[]; waiting: string[] }>;
  read(path: string): Promise<string | null>;
  size(path: string): Promise<number | null>;
  write(path: string, text: string): Promise<void>;
  writePicture(path: string, base64: string): Promise<void>;
  remove(path: string): Promise<void>;
  holdOn(): Promise<void>;
  isDone(): Promise<void>;
}

/**
 * One folder of another app that stays ours after a restart, from modules/vault-folder. Null where the app
 * was built without it, such as Expo Go. Which folder it is belongs to the phone and not to the journal.
 */
export const vaultFolder = requireOptionalNativeModule<VaultFolder>('VaultFolder');
