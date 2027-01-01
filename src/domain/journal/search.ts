/** Finds words in the journal and puts the best matches first. */

import { onceFor } from '@/domain/basics/once';
import { inOrder } from '@/domain/basics/order';
import { titleOf, toWords } from '@/domain/writing/markdown';
import { bare, fold } from '@/domain/world/person';

export type RecordKind =
  | 'game'
  | 'entry'
  | 'person'
  | 'place'
  | 'map'
  | 'connection'
  | 'achievement'
  /** By what it shows, in the player's words. */
  | 'photo'
  /** On a timeline. */
  | 'event'
  | 'review'
  /** One part of a script. */
  | 'script'
  | 'session'
  | 'link'
  | 'collection'
  | 'thought';

/** One thing in the journal, with every text that finds it. */
export type SearchRecord = {
  kind: RecordKind;
  id: string;
  /** Null for what belongs to no single game. */
  gameId: string | null;
  title: string;
  texts: (string | null)[];
  at: string;
  /** One line of a checklist, which the list already stands for. */
  isStep?: true;
  /** A link to a manual or a guide, which is read in the app. */
  isGuide?: true;
};

export type SearchHit = SearchRecord & {
  /** The text that matched, when the title doesn't show why. */
  because: string | null;
};

/** Their title is the text itself, which can have Markdown in it. */
const isWritten = new Set<RecordKind>(['entry', 'review', 'session', 'thought']);

type Prepared = { shown: string; title: string; texts: string[]; all: string; bareAll?: string };

/** The words of each record, ready to compare. Every letter that is typed looks through all of them again. */
const prepared = new WeakMap<SearchRecord, Prepared>();

/**
 * The text of a record, ready to compare: without signs, capitals and accents. That takes a while for a
 * long journal, so it is done once for each record and kept.
 */
const prepare = (record: SearchRecord): Prepared =>
  onceFor(prepared, record, () => {
    const shown = isWritten.has(record.kind) ? toWords(record.title) : record.title;
    const title = fold(shown);
    const texts = record.texts.flatMap((text) => (text ? [toWords(text)] : []));
    return { shown, title, texts, all: [title, ...texts.map(fold)].join('\n') };
  });

/** Best first: a title that starts with the words, then any title, then everything else. */
export function search(records: SearchRecord[], typed: string): SearchHit[] {
  const words = fold(typed).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  // Signs may be left out, but typing only signs still finds them.
  const bareWords = words.map(bare);
  const bareStart = bare(typed).replace(/\s+/g, ' ');
  const hasAll = (folded: string, bareOf = () => bare(folded)) => {
    if (words.every((word) => folded.includes(word))) return true;
    const plain = bareOf();
    return bareWords.every((word, at) => (word ? plain.includes(word) : folded.includes(words[at])));
  };
  const hits: { hit: SearchHit; rank: number }[] = [];
  for (const record of records) {
    const ready = prepare(record);
    const { shown, title, texts, all } = ready;
    if (!hasAll(all, () => (ready.bareAll ??= bare(all)))) continue;
    const inTitle = hasAll(title);
    const says = (text: string) =>
      words.some((word) => fold(text).includes(word)) ||
      bareWords.some((word) => word && bare(text).includes(word));
    const found = inTitle ? undefined : texts.find(says);
    hits.push({
      hit: { ...record, title: shown, because: found ? around(found, words) : null },
      rank:
        (title.startsWith(words[0]) || (bareStart && bare(title).startsWith(bareStart))) && inTitle
          ? 0
          : inTitle
            ? 1
            : 2,
    });
  }
  return hits.sort((a, b) => a.rank - b.rank || inOrder(b.hit.at, a.hit.at)).map(({ hit }) => hit);
}

/** What a player goes back to. The recap has the stopping points, and the parts of a script would fill the list. */
const comeBackTo = new Set<RecordKind>(['entry', 'person', 'place', 'map', 'review', 'thought']);

/** What was written or changed last, newest first, for before anything is typed. */
export const lately = (records: SearchRecord[], most: number): SearchHit[] =>
  records
    .filter(({ kind, isStep }) => comeBackTo.has(kind) && !isStep)
    .sort((a, b) => inOrder(b.at, a.at))
    .slice(0, most)
    .map((record) => ({
      ...record,
      title: isWritten.has(record.kind) ? titleOf(record.title) : record.title,
      because: null,
    }));

const shown = 90;

/** The part of a long text where the word is. */
function around(text: string, words: string[]): string {
  const letters = Array.from(text.replace(/\s+/g, ' '));
  if (letters.length <= shown) return letters.join('');
  const folded = letters.map((letter) => fold(letter) || ' ').join('');
  const at = Math.max(
    0,
    Math.min(...words.map((word) => folded.indexOf(word)).filter((index) => index >= 0)),
  );
  const start = Number.isFinite(at) ? Math.max(0, at - 30) : 0;
  const end = start + shown;
  return `${start > 0 ? '…' : ''}${letters.slice(start, end).join('').trim()}${end < letters.length ? '…' : ''}`;
}
