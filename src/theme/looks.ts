import { desktopDark, desktopLight } from './desktop';
import type { Theme } from './theme';
import { warmTerminal } from './warm-terminal';

/** The keys are saved in the journal, so never rename one. Names can change. */
export const looks = {
  'warm-terminal': { name: 'Warm terminal', theme: warmTerminal },
  'desktop-light': { name: 'Desktop, light', theme: desktopLight },
  'desktop-dark': { name: 'Desktop, dark', theme: desktopDark },
} satisfies Record<string, { name: string; theme: Theme }>;

export type LookId = keyof typeof looks;

export const defaultLook: LookId = 'warm-terminal';
export const lookIds = Object.keys(looks) as LookId[];

/** Falls back to the default if the saved look no longer exists. */
export const toLookId = (saved: string | null): LookId => lookIds.find((id) => id === saved) ?? defaultLook;
