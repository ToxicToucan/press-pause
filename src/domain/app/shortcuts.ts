/** The keys on a PC. The page about them and what listens to them both read this. */

import { mainTabs } from '@/config/main-tabs';

export type Does =
  | { page: string }
  /** What it does depends on the page. */
  | { does: 'back' | 'save' | 'undo' | 'full' };

export type Shortcut = {
  /** As a browser names it, in small letters. */
  key: string;
  ctrl?: boolean;
  alt?: boolean;
  label: string;
} & Does;

export const shortcuts: Shortcut[] = [
  { key: 'n', ctrl: true, label: 'Write something down', page: '/inbox' },
  { key: 'g', ctrl: true, label: 'Add a game', page: '/add-game' },
  { key: 'f', ctrl: true, label: 'Search', page: '/search' },
  { key: 's', ctrl: true, label: 'Save what you’re writing', does: 'save' },
  { key: 'z', ctrl: true, label: 'Undo, in a drawing or while a message offers it', does: 'undo' },
  { key: 'escape', label: 'Close what’s open, or go back', does: 'back' },
  { key: 'arrowleft', alt: true, label: 'Go back', does: 'back' },
  { key: '1', ctrl: true, label: mainTabs.index, page: '/' },
  { key: '2', ctrl: true, label: mainTabs.inbox, page: '/inbox' },
  { key: '3', ctrl: true, label: mainTabs.player, page: '/player' },
  { key: '4', ctrl: true, label: mainTabs.more, page: '/more' },
  { key: 'f11', label: 'Fill the screen', does: 'full' },
];

type Pressed = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };

/** A Mac has its own key where a PC has Ctrl. */
export const findShortcut = ({ key, ctrlKey, metaKey, altKey, shiftKey }: Pressed): Shortcut | undefined =>
  shiftKey
    ? undefined
    : shortcuts.find(
        (one) =>
          one.key === key.toLowerCase() &&
          (one.ctrl ?? false) === (ctrlKey || metaKey) &&
          (one.alt ?? false) === altKey,
      );

const names: Record<string, string> = { escape: 'Esc', arrowleft: 'Left arrow', f11: 'F11' };

/** Such as "Ctrl + N". */
export const sayKeys = ({ key, ctrl, alt }: Shortcut): string =>
  [ctrl && 'Ctrl', alt && 'Alt', names[key] ?? key.toUpperCase()].filter(Boolean).join(' + ');

/** What a browser does with these would only confuse in an app: print it, look into its code, or start over. */
export const isBrowserKey = ({ key, ctrlKey }: Pressed): boolean =>
  /^(f3|f5|f7)$/i.test(key) || (ctrlKey && /^[prjuhdegos]$/i.test(key));
