/** The pages of Options that Search can find. */

import { isDesktop } from '@/config/desktop';
import { fold } from '@/domain/world/person';

/** Pages that search finds too, with the words someone might look for them with. */
const appPages = [
  {
    path: '/look',
    label: 'Look and feel',
    words:
      'settings font text size letters glow ratings stars percentage covers buzz vibration haptics small sounds case click trash bin dragging delete',
  },
  { path: '/colors', label: 'Colors', words: 'settings theme dark light mode midnight beige' },
  { path: '/game-page', label: 'Game page', words: 'settings banner backdrop picture cover colors tab' },
  {
    path: '/layouts',
    label: 'Layout for new games',
    words: 'settings simple full story detective completionist collector boxes tabs page start template',
  },
  {
    path: '/shelves',
    label: 'Shelves',
    words: 'settings bookcase covers spines stacks simple no home genre names joke console logo box',
  },
  {
    path: '/timer',
    label: 'Timer',
    words: 'settings clock session island widget lock screen stay keep on awake sleep',
  },
  {
    path: '/lock',
    label: 'Lock and privacy',
    words: 'settings face id touch id windows hello pin passcode password security',
  },
  {
    path: '/writing',
    label: 'Writing and listening',
    words: 'settings voice memos scripts photos album microphone dictation talk',
  },
  { path: '/other-apps', label: 'Other apps', words: 'excel steam playnite obsidian import export' },
  {
    path: '/voice',
    label: "Listen's voice",
    words: 'settings read aloud speed skip sound names british american reaper',
  },
  {
    path: '/scripts',
    label: 'Scripts',
    words: 'settings video review essay youtube write script length speed',
  },
  { path: '/notepad', label: 'Notepad mode', words: 'folders pages markdown obsidian write tree' },
  {
    path: '/player',
    label: 'Player',
    words: 'avatar profile name character level badges look outfit costume',
  },
  { path: '/to-dos', label: 'To-dos', words: 'todo goals tasks checklist every game all open' },
  { path: '/pick', label: 'What should I play?', words: 'random choose game' },
  { path: '/numbers', label: 'Your year', words: 'numbers stats statistics hours time played months recap' },
  { path: '/collections', label: 'Collections', words: 'lists shelves categories groups' },
  { path: '/up-next', label: 'Up next', words: 'queue backlog order' },
  {
    path: '/descriptions',
    label: 'Descriptions',
    words: 'look up fill in every game about developer publisher players igdb library',
  },
  { path: '/photos', label: 'Photos', words: 'pictures images space storage' },
  { path: '/backup', label: 'Backup and restore', words: 'save copy file export import' },
  { path: '/spreadsheet', label: 'Excel', words: 'spreadsheet export import steam playnite library' },
  { path: '/obsidian', label: 'Obsidian', words: 'export markdown notes files vault sync folder' },
  {
    path: '/sync',
    label: 'Sync',
    words: 'cloud devices computer pc windows account login link code profile share between',
  },
  { path: '/deleted', label: 'Deleted', words: 'trash bin restore undo bring back' },
  { path: '/keys', label: 'Mouse and keyboard', words: 'shortcuts keys hotkeys controls', isForPc: true },
  { path: '/report', label: 'Report a problem', words: 'bug help contact feedback' },
  { path: '/about', label: 'About', words: 'version credits license' },
] as const;

/** Too short a word is in almost all of them. */
const leastLetters = 3;

/**
 * The pages of the app that fit what was typed. Each typed word has to begin a word of the page, in any
 * order, so "lock fa" finds Face ID lock.
 */
export function findPages(typed: string) {
  const words = fold(typed).split(/\s+/).filter(Boolean);
  if (words.join('').length < leastLetters) return [];
  return appPages.filter((page) => {
    if ('isForPc' in page && !isDesktop) return false;
    const all = fold(`${page.label} ${page.words}`).split(/\s+/);
    return words.every((word) => all.some((one) => one.startsWith(word)));
  });
}
