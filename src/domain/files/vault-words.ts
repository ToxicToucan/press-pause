/** What came of the last look into the folder. */

import { isDesktop } from '@/config/desktop';

type News = {
  received: number;
  welcomed: number;
  doubled: number;
  held: string[];
  refused: string[];
  waiting: number;
};

type State =
  | { is: 'off' }
  | { is: 'working' }
  | { is: 'lost' }
  | { is: 'failed' }
  | { is: 'gone'; vault: string }
  | { is: 'on'; vault: string; isVault: boolean; news: News; at: Date };

const pages = (count: number) => (count === 1 ? '1 page' : `${count} pages`);
/** The first few by name, because a long list says less. */
const names = (list: string[]) =>
  list.length > 3
    ? `${list
        .slice(0, 3)
        .map((name) => `"${name}"`)
        .join(', ')} and ${list.length - 3} more`
    : list.map((name) => `"${name}"`).join(', ');

/** The state of the switch in words, with the button that helps. */
export function sayVault(state: State): { text: string; isProblem?: boolean; button?: string } {
  if (state.is === 'off') return { text: '' };
  if (state.is === 'working') return { text: 'Looking in your vault…' };
  // First what went wrong. Each says that the notes are safe, because that is the first thing a player
  // worries about.
  if (state.is === 'lost') {
    return {
      text: "The folder can't be opened right now. Your notes are safe in the app, and what you write here goes to Obsidian once the folder is back. If this stays, pick your vault again.",
      isProblem: true,
      button: 'Pick your vault again',
    };
  }
  if (state.is === 'gone') {
    return {
      text: `The notes aren't in "${state.vault}" any more. They are all still in the app. Put the folder back, or let the app write them again.`,
      isProblem: true,
      button: 'Write them again',
    };
  }
  if (state.is === 'failed') {
    return {
      text: "Something went wrong with the folder. Your notes are safe in the app. It tries again by itself. Check that there's room left.",
      isProblem: true,
      button: 'Try again',
    };
  }
  // From here on it worked. Only the sentences that apply are kept, so usually it is one line.
  const { vault, isVault, news, at } = state;
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const came = news.received + news.welcomed;
  return {
    text: [
      `Your notes are in "${vault}". Up to date at ${time}.`,
      came > 0 && `${pages(came)} came in from Obsidian.`,
      news.doubled > 0 &&
        `${pages(news.doubled)} changed in both places, so both are kept. The other one has "(from Obsidian)" or "(my changes)" in its name.`,
      news.held.length > 0 &&
        `${names(news.held)} changed in Obsidian and waits, because it is open or half-written in the app.`,
      news.refused.length > 0 && `The app can't read ${names(news.refused)}, so nothing was changed there.`,
      news.waiting > 0 &&
        `iCloud is still bringing ${news.waiting === 1 ? '1 file' : `${news.waiting} files`}.`,
      !isVault &&
        isDesktop &&
        `Obsidian hasn't used "${vault}" as a vault yet. Open that folder as a vault there.`,
      !isVault &&
        !isDesktop &&
        `Obsidian hasn't used "${vault}" as a vault yet. An iPhone only opens those under Obsidian, in On My iPhone or iCloud Drive.`,
    ]
      .filter(Boolean)
      .join(' '),
    button: 'Check now',
  };
}
