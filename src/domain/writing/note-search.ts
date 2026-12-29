/** Makes the words for a web search from a note. */

import { staysInApp } from '@/domain/journal/hidden';
import { titleOf } from './markdown';

/** More than this says less to a search engine, and sends more than it needs. */
const longest = 80;

/** What to search the web for about a note: its game and what it is called. Null when that name is hidden. */
export function wordsToSearch(game: string, note: { text: string; hidden: string[] }): string | null {
  if (staysInApp(note)) return null;
  const name = titleOf(note.text).replace(/\s+/g, ' ');
  if (name.length <= longest) return `${game} ${name}`.trim();
  // One letter more shows whether the last word is whole.
  const wholeWords = name.slice(0, longest + 1).replace(/\s+\S*$/, '');
  return `${game} ${wholeWords.slice(0, longest)}`;
}
