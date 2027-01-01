/** Turns American sounds into British ones, by rules. */

import type { Dictionary } from './read-aloud';

/**
 * British sounds, for Kokoro's British speakers. They are worked out from the American word list and
 * from how a word is spelled, so there is no second list to ship. They are written the same way, with
 * three vowels only British English has: OH in "lot", EA in "there" and IA in "near".
 */
const isVowel = (phone: string | undefined) => phone !== undefined && /\d$/.test(phone);

/** What a vowel becomes when the R after it isn't said. */
const beforeQuietR: Record<string, string> = {
  AE: 'EA',
  EH: 'EA',
  IH: 'IA',
  IY: 'IA',
  UH: 'AO',
  UW: 'AO',
};

/** Words with the long A of "bath", by how they begin or by a part nothing else has. */
const longA = new RegExp(
  '^(?:' +
    [
      "after(?!math)|answer|ask|aunt|aghast|bask(?!er)|bath(?!o|y)|branch|brass|broadcast|calf|calv|can't|cast(?!ig)",
      'chance(?!l)|chandler|chant|clasp|class(?!i[cf])|craft|dance|dancing|daft|disaster|draft|drama$|example|fast|flask|forecast',
      'france|gasp|ghastly|giraffe|glance|glancing|glass|graft|grant|graph$|grasp|grass|half|halv|lance|lancing|last|laugh',
      'mask(?!o)|mast(?!i[cf])|nasty|outcast|overcast|outlast|pass(?!a[bg]|en|i[ov])|past(?!a|e|ic|ri)|path(?!e|o)|photographs?$|plant(?!ain)',
      "plaster|prance|raft|ranch|rasp(?!u)|rather|shaft|shan't|slant|staff|task|trance|vantage|vast|wrath",
    ].join('|') +
    ')|castle|(?:ad|dis|ad)vantage|advanc|enhanc|enchant|master|command|demand|reprimand|behalf|craft|glass|grass|' +
    'path(?:s|way|finder)?$|proof?class|baske?t|aircraft|alas$|blast|contrast|repast|surpass|trespass|encas?tle|unask|unmask|freelanc|(?:tele|para|auto)graphs?$',
);
/** An O before a said R that is short, as in "forest". It is long in "story". */
const shortO =
  /orr(?!y$)|sorry|foreign|forest|florist|florid|floren|orange|origin|horri|moral|majority|minority|authorit|priorit|histori[ac]|euphoric|coral|corona|oracle|orator|quarr|warr[ei]n|warrior|tomorrow|borrow/;
/** An A before a said R that is short, as in "carry". It is long in "area" and "vary". */
const shortA =
  /arr|charac|charit|comparis|paris|paral|parad|paras|parag|carav|cara[mt]|carol|caric|garag|guarant|barit|ariz|barom|clari|solidar|popular|arab|marath|marin|maris|narc|sarac|harass|apparat|transparen/;
/** Words with the sound of "you" that Americans leave out, as in "new" and "duty". */
const withYou = /(?:[dnt]|(?:as|con|re|pre|sub)s)(?:u(?!r$)|ew|eu)/;
const longI =
  /^(?:agile|docile|fertile|fragile|futile|hostile|missiles?|mobile|projectiles?|reptiles?|sterile|textiles?|tactile|versatile|volatile|virile)$/;

/** An O that is long, as in "bought" and "call". It is short in "along". */
const withAw = /au(?!st)|august|aw|ough(?!t?$)|ought|oa|al[lkt]|^al(?:so|w)/;

/** What the rules can't know. */
const known: Record<string, string> = {
  again: 'AH0 G EH1 N',
  aren: 'AA1 N',
  "aren't": 'AA1 N T',
  ate: 'EH1 T',
  because: 'B IH0 K OH1 Z',
  clerk: 'K L AA1 K',
  data: 'D EY1 T AH0',
  dude: 'D UW1 D',
  dudes: 'D UW1 D Z',
  either: 'AY1 DH AH0',
  era: 'IA1 R AH0',
  figure: 'F IH1 G AH0',
  figures: 'F IH1 G AH0 Z',
  garage: 'G AE1 R AA0 ZH',
  herb: 'HH ER1 B',
  herbs: 'HH ER1 B Z',
  leisure: 'L EH1 ZH AH0',
  lever: 'L IY1 V AH0',
  levers: 'L IY1 V AH0 Z',
  lieutenant: 'L EH0 F T EH1 N AH0 N T',
  mayor: 'M EA1',
  neither: 'N AY1 DH AH0',
  potion: 'P OW1 SH AH0 N',
  process: 'P R OW1 S EH2 S',
  progress: 'P R OW1 G R EH2 S',
  route: 'R UW1 T',
  routes: 'R UW1 T S',
  schedule: 'SH EH1 JH UW0 L',
  scheduled: 'SH EH1 JH UW0 L D',
  schedules: 'SH EH1 JH UW0 L Z',
  shone: 'SH OH1 N',
  status: 'S T EY1 T AH0 S',
  tomato: 'T AH0 M AA1 T OW0',
  vase: 'V AA1 Z',
  water: 'W AO1 T AH0',
  waters: 'W AO1 T AH0 Z',
  without: 'W IH0 DH AW1 T',
  wrath: 'R OH1 TH',
  yeah: 'Y EA1',
  z: 'Z EH1 D',
  'z.': 'Z EH1 D',
  zebra: 'Z EH1 B R AH0',
  // Small words keep their whole vowel. With the short one, Kokoro says "you're" for "you".
  as: 'AE1 Z',
  at: 'AE1 T',
  for: 'F AO1',
  from: 'F R OH1 M',
  had: 'HH AE1 D',
  has: 'HH AE1 Z',
  of: 'OH1 V',
  that: 'DH AE1 T',
  was: 'W OH1 Z',
  what: 'W OH1 T',
  you: 'Y UW1',
  your: 'Y AO1',
};

/** "Library" and "territory" lose the weight on their end. */
const lighterEnd = (word: string, phones: string[]) =>
  /[ao]r(?:y|ies)$/.test(word) && phones.length > 6
    ? phones.map((phone, at) => (/^(?:EH|AO)[02]$/.test(phone) && phones[at + 1] === 'R' ? 'AH0' : phone))
    : phones;

/**
 * The sounds of one word, from American to British. Most of it is about the r, which is only said
 * before a vowel.
 */
function toBritish(word: string, american: string[]): string[] {
  const phones = lighterEnd(word, american);
  const said: string[] = [];
  phones.forEach((phone, at) => {
    const next = phones[at + 1];
    if (phone === 'R' && !isVowel(next)) {
      // "Fire" and "hour" get a second vowel instead.
      if (/^A[WY]/.test(phones[at - 1] ?? '')) said.push('AH0');
      return;
    }
    if (!isVowel(phone)) return void said.push(phone);
    const kind = phone.slice(0, -1);
    const weight = phone.slice(-1);
    const isBeforeR = next === 'R';
    const isRSaid = isBeforeR && isVowel(phones[at + 2]);
    const say = (vowel: string) => said.push(vowel + weight);

    if (kind === 'ER') {
      if (weight === '0') said.push('AH0');
      else say(isVowel(next) && /urr|our|orr/.test(word) ? 'AH' : 'ER');
      // "Hurry" keeps its r, and "her" doesn't.
      if (isVowel(next)) said.push('R');
    } else if (isBeforeR && !isRSaid) say(beforeQuietR[kind] ?? kind);
    else if (isRSaid && (kind === 'IH' || kind === 'IY')) say(/irr|mira|spiri|lyri/.test(word) ? 'IH' : 'IA');
    else if (isRSaid && (kind === 'EH' || kind === 'AE'))
      say(shortA.test(word) ? 'AE' : /er/.test(word) && !/where|there/.test(word) ? 'EH' : 'EA');
    else if (isRSaid && kind === 'AA' && /o|wa|qua/.test(word)) say('OH');
    else if (isRSaid && kind === 'AO') say(shortO.test(word) ? 'OH' : 'AO');
    else if (kind === 'AE' && longA.test(word) && !(at === 0 && word.startsWith('adv'))) say('AA');
    else if (kind === 'AA' && !isBeforeR) {
      if (withAw.test(word) && !/swall|wallet/.test(word)) say('AO');
      else say(!/o|wa|qua|ach|yacht/.test(word) || /ath|alm/.test(word) ? 'AA' : 'OH');
    } else if (kind === 'AO' && !isBeforeR) say(withAw.test(word) || /war/.test(word) ? 'AO' : 'OH');
    else if (kind === 'UW' && /^(?:[DNT]|S)$/.test(said.at(-1) ?? '') && withYou.test(word)) {
      said.push('Y');
      say('UW');
    } else if (kind === 'AH' && next === 'L' && longI.test(word)) said.push('AY2');
    else if (
      /^(?:AH|IH)$/.test(kind) &&
      next === 'Z' &&
      /i[sz]ations?$/.test(word) &&
      phones[at + 2] === 'EY1'
    )
      said.push('AY0');
    else said.push(phone);
  });
  return said;
}

/** The dictionary of an American voice, for a British one. */
export const britishDictionary = ({ find, guess }: Dictionary): Dictionary => ({
  find: (word) => {
    if (Object.hasOwn(known, word)) return known[word].split(' ');
    const phones = find(word);
    return phones && toBritish(word, phones);
  },
  guess: (word) => toBritish(word, guess(word)),
  turn: toBritish,
});
