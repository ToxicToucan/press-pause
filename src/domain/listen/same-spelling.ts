/**
 * Words that are written the same and said in two ways, such as "read" and "wind". Which one it is shows in
 * the words around it. The rules are small, and wrong now and then, but better than always the same one.
 */

const set = (words: string) => new Set(words.split(' '));

/** After one of these comes something that is done, as in "to live" and "you read". */
const doers = set(
  'to will would can could should must may might shall do does did don’t doesn’t didn’t can’t cannot won’t ' +
    'couldn’t wouldn’t shouldn’t let’s i you we they who please i’ll you’ll we’ll they’ll he’ll she’ll it’ll',
);
/** Words that may stand in between and change nothing. */
const between = /ly$|^(?:not|never|also|just|always|often|still|now|then|even|soon|already|finally|only)$/;
const determiners = set(
  'a an the this that these those my your his her its our their each every some any no one',
);
const being = set('is are was were be been being am isn’t aren’t wasn’t weren’t it’s that’s he’s she’s i’m');
const having = set('has have had having i’ve you’ve we’ve they’ve haven’t hasn’t hadn’t');
const asking = set('do does did can could should will would must may might to let');
const thing = set(
  'the a an this that these those my your his her its our their it them him me us all each every',
);
const past = /^(?:was|were|had|sat|came|went|took|got|said|stood|found|made|\w{2,}ed)$/;
const longAgo = /^(?:yesterday|ago|last|once|earlier)$/;
const usual = /^(?:every|often|always|usually|when|whenever|if|sometimes|daily)$/;

type Around = { before: string[]; next: string; prev: string; line: string[]; isCapital: boolean };
type Way = (around: Around) => string;

const isDone = ({ prev }: Around) => doers.has(prev);
const isThing = ({ prev }: Around) => determiners.has(prev);
/** A word with the weight on its end when it is something that is done, as in "to record". */
const weight =
  (named: string, done: string): Way =>
  (around) =>
    isDone(around) ? done : named;

const read: Way = ({ before, next, line }) => {
  const [now, then] = ['R IY1 D', 'R EH1 D'];
  for (const [at, word] of before.slice(0, 4).entries()) {
    if (asking.has(word)) return now;
    if (being.has(word) || having.has(word)) return then;
    if (determiners.has(word) && !thing.has(next)) return now;
    if (/^(?:he|she|it|who|i|we|they)$/.test(word)) {
      if (asking.has(before[at + 1])) return now;
      return /^(?:i|we|they|who)$/.test(word) && line.some((one) => usual.test(one)) ? now : then;
    }
    if (word === 'you') return now;
  }
  if (before.length === 0) return now;
  if (line.some((one) => longAgo.test(one)) || before.some((one) => past.test(one))) return then;
  // "Anna read the letter", but "People read the paper".
  return thing.has(next) && !/^(?:and|or|then|people)$|s$/.test(before[0]) ? then : now;
};

const lives = set(
  'our their my your his the many save saved lost of human past extra more two three nine everyday',
);
const aroundLive = set('in on with at near here there for by under together alone without forever longer');
const away = /^(?:up|down|off|apart|away|through|out|open|around|back)$/;

const ways: Record<string, Way> = {
  read,
  live: (around) =>
    isDone(around) ||
    around.prev === 'people' ||
    (aroundLive.has(around.next) && /s$/.test(around.prev) && !being.has(around.prev))
      ? 'L IH1 V'
      : 'L AY1 V',
  lives: ({ prev }) => (lives.has(prev) ? 'L AY1 V Z' : 'L IH1 V Z'),
  wind: (around) =>
    isDone(around) || (away.test(around.next) && !isThing(around)) ? 'W AY1 N D' : 'W IH1 N D',
  winds: ({ prev, next }) => (away.test(next) && !determiners.has(prev) ? 'W AY1 N D Z' : 'W IH1 N D Z'),
  tear: (around) =>
    isDone(around) || away.test(around.next) || around.next === 'in' ? 'T EH1 R' : 'T IH1 R',
  tears: ({ prev, next }) => (/^(?:he|she|it)$/.test(prev) || away.test(next) ? 'T EH1 R Z' : 'T IH1 R Z'),
  lead: ({ prev, next }) =>
    /^(?:pipes?|paint|poisoning|bullets?|weights?|based|free)$/.test(next) || prev === 'of'
      ? 'L EH1 D'
      : 'L IY1 D',
  close: (around) =>
    isDone(around) ||
    (around.before.length === 0 && around.next !== 'to') ||
    (around.prev === 'and' && thing.has(around.next))
      ? 'K L OW1 Z'
      : 'K L OW1 S',
  use: (around) =>
    isDone(around) || around.before.length === 0 || (thing.has(around.next) && !isThing(around))
      ? 'Y UW1 Z'
      : 'Y UW1 S',
  uses: ({ prev, next }) =>
    /^(?:he|she|it|who|that|which)$/.test(prev) || thing.has(next) ? 'Y UW1 Z IH0 Z' : 'Y UW1 S IH0 Z',
  excuse: (around) => (isDone(around) || thing.has(around.next) ? 'IH0 K S K Y UW1 Z' : 'IH0 K S K Y UW1 S'),
  wound: ({ next, prev }) =>
    away.test(next) || (being.has(prev) && next === 'tightly') ? 'W AW1 N D' : 'W UW1 N D',
  // In a game it is mostly the one with arrows.
  bow: (around) =>
    isDone(around) ||
    around.before.some((one) => /^(?:take|takes|took)$/.test(one)) ||
    (/^(?:down|to|before)$/.test(around.next) && !isThing(around) && !/ed$/.test(around.prev))
      ? 'B AW1'
      : 'B OW1',
  bows: ({ prev }) => (/^(?:he|she|it|who)$/.test(prev) ? 'B AW1 Z' : 'B OW1 Z'),
  bass: ({ next }) => (/^(?:fish|fishing|lake)$/.test(next) ? 'B AE1 S' : 'B EY1 S'),
  polish: ({ isCapital, before }) => (isCapital && before.length > 0 ? 'P OW1 L IH0 SH' : 'P AA1 L IH0 SH'),
  record: weight('R EH1 K ER0 D', 'R AH0 K AO1 R D'),
  records: ({ prev }) => (/^(?:he|she|it|who)$/.test(prev) ? 'R AH0 K AO1 R D Z' : 'R EH1 K ER0 D Z'),
  present: weight('P R EH1 Z AH0 N T', 'P R IY0 Z EH1 N T'),
  object: weight('AA1 B JH EH0 K T', 'AH0 B JH EH1 K T'),
  project: weight('P R AA1 JH EH0 K T', 'P R AH0 JH EH1 K T'),
  conduct: weight('K AA1 N D AH0 K T', 'K AH0 N D AH1 K T'),
  estimate: weight('EH1 S T AH0 M AH0 T', 'EH1 S T AH0 M EY2 T'),
  separate: weight('S EH1 P R AH0 T', 'S EH1 P ER0 EY2 T'),
  content: ({ prev }) => (being.has(prev) ? 'K AH0 N T EH1 N T' : 'K AA1 N T EH0 N T'),
  permit: (around) => (isThing(around) ? 'P ER1 M IH2 T' : 'P ER0 M IH1 T'),
  resume: (around) => (isThing(around) && !thing.has(around.next) ? 'R EH1 Z AH0 M EY2' : 'R IH0 Z UW1 M'),
};

const plain = (word: string) =>
  word
    .toLowerCase()
    .replace(/['`]/g, '’')
    .replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');

/** The sounds of a word that has two ways, as an American says them. Null for every other word. */
export function soundsHere(words: string[], at: number): string[] | null {
  const word = plain(words[at]);
  if (!Object.hasOwn(ways, word)) return null;
  // Only this part of the sentence counts, and the nearest word comes first.
  let start = at;
  while (start > 0 && !/[.!?;:]["”’)]*$/.test(words[start - 1])) start--;
  const before = words
    .slice(start, at)
    .map(plain)
    .filter((one) => one && !between.test(one))
    .reverse();
  const isOver = /[.!?;:,)]$/.test(words[at]);
  return ways[word]({
    before,
    prev: before[0] ?? '',
    next: isOver ? '' : plain(words[at + 1] ?? ''),
    line: words.map(plain),
    isCapital: /^\W*\p{Lu}/u.test(words[at]),
  }).split(' ');
}
