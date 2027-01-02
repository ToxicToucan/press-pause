/** The pages of Options that Search can find. */

import { isOwnersCopy } from '@/config/app-info';
import { isDesktop } from '@/config/desktop';
import { isAndroid } from '@/config/phone';
import { fold } from '@/domain/world/person';

/** Pages that search finds too, with the words someone might look for them with. */
const appPages = [
  {
    path: '/look',
    label: 'Look and feel',
    words:
      'settings font text size letters glow ratings stars percentage covers buzz vibration haptics small sounds case click trash bin dragging delete appearance bigger easy read vibrate mute silent',
  },
  {
    path: '/colors',
    label: 'Colors',
    words: 'settings theme dark light mode midnight beige colour background night palette appearance',
  },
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
    words: 'settings clock session island widget lock screen stay keep on awake sleep focus mode buttons',
  },
  {
    path: '/lock',
    label: 'Lock and privacy',
    words: 'settings face id touch id windows hello pin passcode password security private',
  },
  {
    path: '/writing',
    label: 'Writing and listening',
    words: 'settings voice memos scripts photos album microphone dictation talk speech',
  },
  { path: '/other-apps', label: 'Other apps', words: 'excel steam playnite obsidian import export' },
  {
    path: '/voice',
    label: "Listen's voice",
    words: 'settings read aloud speed skip sound names british american reaper text to speech narrator',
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
  { path: '/to-dos', label: 'To-dos', words: 'todo to do goals tasks checklist every game all open' },
  { path: '/pick', label: 'What should I play?', words: 'random choose game suggest recommend' },
  { path: '/numbers', label: 'Your year', words: 'numbers stats statistics hours time played months recap' },
  { path: '/collections', label: 'Collections', words: 'lists shelves categories groups tags' },
  { path: '/up-next', label: 'Up next', words: 'queue backlog order' },
  {
    path: '/descriptions',
    label: 'Descriptions',
    words: 'look up fill in every game about developer publisher players igdb library',
  },
  { path: '/photos', label: 'Photos', words: 'pictures images space storage gallery' },
  {
    path: '/backup',
    label: 'Backup and restore',
    words: 'save copy file export import back up data move transfer new phone automatic folder icloud check',
  },
  { path: '/spreadsheet', label: 'Excel', words: 'spreadsheet export import steam playnite library' },
  { path: '/obsidian', label: 'Obsidian', words: 'export markdown notes files vault sync folder' },
  {
    path: '/sync',
    label: 'Sync',
    words: 'cloud devices computer pc windows account login link code profile share between',
  },
  { path: '/deleted', label: 'Deleted', words: 'trash bin restore undo bring back recover undelete' },
  { path: '/keys', label: 'Mouse and keyboard', words: 'shortcuts keys hotkeys controls', isForPc: true },
  {
    path: '/siri',
    label: 'Siri and the Action button',
    words: 'settings shortcut shortcuts voice start timer recap note hey',
    isForIPhone: true,
  },
  {
    path: '/move',
    label: 'Move to TestFlight',
    words: 'backup switch sideloaded app copy transfer',
    isForIPhone: true,
    isForOwner: true,
  },
  {
    path: '/try-out',
    label: 'Does it work?',
    words: 'test try check answers works',
    isForIPhone: true,
    isForOwner: true,
  },
  { path: '/report', label: 'Report a problem', words: 'bug help contact feedback support broken crash' },
  { path: '/about', label: 'About', words: 'version credits license' },
  { path: '/privacy', label: 'Privacy', words: 'private data policy internet tracking' },
  { path: '/credits', label: 'Credits', words: 'license licenses thanks who made' },
] as const;

/** Too short a word is in almost all of them. */
const leastLetters = 3;

/** Words around the one that counts, as in "turn off the sounds". */
const fillers = new Set(
  'a an and app change do for how i in is my of off on set the to turn where'.split(' '),
);

/** Whether a typed word begins this one. People also type "themes" where a page says "theme". */
const begins = (one: string, typed: string) =>
  one.startsWith(typed) ||
  (typed.length > leastLetters && typed.endsWith('s') && one.startsWith(typed.slice(0, -1)));

/**
 * The pages of the app that fit what was typed. Each typed word has to begin a word of the page, in any
 * order, so "lock fa" finds Face ID lock. Fillers are left out, unless nothing else was typed, as in "to do".
 */
export function findPages(typed: string) {
  const all = fold(typed).split(/\s+/).filter(Boolean);
  const telling = all.filter((word) => !fillers.has(word));
  const words = telling.length > 0 ? telling : all;
  if (words.join('').length < leastLetters) return [];
  return appPages.filter((page) => {
    if ('isForPc' in page && !isDesktop) return false;
    if ('isForIPhone' in page && (isDesktop || isAndroid)) return false;
    if ('isForOwner' in page && !isOwnersCopy) return false;
    const known = fold(`${page.label} ${page.words}`).split(/\s+/);
    return words.every((word) => known.some((one) => begins(one, word)));
  });
}
