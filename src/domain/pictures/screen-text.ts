/**
 * Turns the words the phone read in a picture of a game's screen into a list of names. Nothing here
 * decides for the player: what doesn't look like a name is kept too, and only starts without a tick.
 */

import type { Part } from './screen-part';

/** One line of words, as the phone read it. */
export type ScreenLine = {
  /** What it says, the best guess first. */
  tries: string[];
  /** From 0 to 1. */
  sureness: number;
  /** Left and right on top, then right and left below, each as x and y in the picture. */
  corners: number[];
};

const areaOf = ({ corners }: ScreenLine) => {
  const xs = corners.filter((_, index) => index % 2 === 0);
  const ys = corners.filter((_, index) => index % 2 === 1);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** Whether two lines are over each other for more than half of the smaller one. */
function isOver(one: ScreenLine, two: ScreenLine): boolean {
  const [a, b] = [areaOf(one), areaOf(two)];
  const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  const smaller = Math.min((a.right - a.left) * (a.bottom - a.top), (b.right - b.left) * (b.bottom - b.top));
  return across > 0 && down > 0 && across * down > smaller / 2;
}

/**
 * Two looks at the same picture as one. The second adds what the first missed, and takes the
 * place of a line only when it was surer of it.
 */
export function joinLooks([first = [], ...more]: ScreenLine[][]): ScreenLine[] {
  return more.reduce((lines, look) => {
    const added = look.filter((line) => !lines.some((other) => isOver(line, other)));
    const better = lines.map((line) => {
      const over = look.filter((other) => isOver(line, other));
      const isOne = over.length === 1 && lines.filter((other) => isOver(over[0], other)).length === 1;
      return isOne && over[0].sureness > line.sureness ? over[0] : line;
    });
    return [...better, ...added];
  }, first);
}

/** Only the lines whose middle is in that part. */
export const linesIn = (lines: ScreenLine[], { x, y, width, height }: Part): ScreenLine[] =>
  lines.filter((line) => {
    const { left, right, top, bottom } = areaOf(line);
    const [across, down] = [(left + right) / 2, (top + bottom) / 2];
    return across >= x && across <= x + width && down >= y && down <= y + height;
  });

/** What the names are, which is the tab the player started from. */
export type ScreenKind = 'item' | 'power' | 'place' | 'person';

export type ScreenName = {
  name: string;
  /** How many the screen says there are. Null when it doesn't say. */
  amount: number | null;
  /** The amount was hard to read, so the page asks for a look. */
  isGuess: boolean;
  /** The phone wasn't sure of the letters. */
  isBlurry: boolean;
  /** What the screen says about it, when it shows that for one of the names. */
  about: string | null;
  /** False for headings, buttons, numbers and sentences. */
  isLikely: boolean;
};

type Line = {
  text: string;
  tries: string[];
  isBlurry: boolean;
  /** As if the screen had been photographed from straight ahead. */
  left: number;
  right: number;
  y: number;
  height: number;
};

const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

/**
 * Lines that are level on the screen run together to one side in a photo taken at an angle. How much
 * each line leans says where it would cross the middle, and that is its real height on the screen.
 */
function straighten(lines: ScreenLine[]): Line[] {
  const seen = lines.map(({ corners: [ax, ay, bx, by, cx, cy, dx, dy], ...line }) => ({
    line,
    x: (ax + bx + cx + dx) / 4,
    y: (ay + by + cy + dy) / 4,
    left: (ax + dx) / 2,
    leftY: (ay + dy) / 2,
    right: (bx + cx) / 2,
    width: Math.hypot(bx - ax, by - ay),
    height: (Math.hypot(dx - ax, dy - ay) + Math.hypot(cx - bx, cy - by)) / 2,
    lean: (by - ay + cy - dy) / (bx - ax + cx - dx || 1),
  }));
  const middle = median(seen.map(({ x }) => x));

  // lean = base + turn * level, with the long lines counting most, because short ones lean at random.
  let [base, turn] = [0, 0];
  const levelOf = (x: number, y: number) => (y - base * (x - middle)) / (1 + turn * (x - middle));
  for (let round = 0; round < 5; round++) {
    let [n, sumY, sumLean, sumYY, sumYLean] = [0, 0, 0, 0, 0];
    for (const { x, y, lean, width } of seen) {
      const weight = width * width;
      const level = levelOf(x, y);
      n += weight;
      sumY += weight * level;
      sumLean += weight * lean;
      sumYY += weight * level * level;
      sumYLean += weight * level * lean;
    }
    const spread = n * sumYY - sumY * sumY;
    turn = seen.length > 3 && spread > 0 ? (n * sumYLean - sumY * sumLean) / spread : 0;
    base = n > 0 ? (sumLean - turn * sumY) / n : 0;
  }

  // Upright edges lean too. The right amount is the one that lines up the most beginnings.
  const height = median(seen.map((item) => item.height));
  const top = median(seen.map(({ y }) => y));
  let best = { score: -1, base: 0, turn: 0 };
  const width = Math.max(1, ...seen.map(({ right }) => right));
  for (let from = -8; from <= 8; from++) {
    for (let to = -8; to <= 8; to++) {
      const slant = { base: from * 0.03, turn: ((to - from) * 0.03) / width };
      const starts = seen.map(
        ({ left, leftY }) => (left - slant.base * (leftY - top)) / (1 + slant.turn * (leftY - top)),
      );
      let score = -(Math.abs(from) + Math.abs(to)) * 0.01;
      for (let a = 0; a < starts.length; a++) {
        for (let b = 0; b < a; b++) {
          const apart = Math.abs(starts[a] - starts[b]) / (height || 1);
          if (apart < 0.5) score += 1 - apart;
        }
      }
      if (score > best.score || best.score === -1) best = { score, ...slant };
    }
  }
  const across = (x: number, y: number) => (x - best.base * (y - top)) / (1 + best.turn * (y - top));
  return seen.map(({ line, x, y, left, leftY, right, height: tall }) => ({
    text: line.tries[0],
    tries: line.tries,
    isBlurry: line.sureness < 0.4,
    left: across(left, leftY),
    right: across(right, 2 * y - leftY),
    y: levelOf(x, y),
    height: tall,
  }));
}

/** Words on the buttons and headings of many games, which are no names of their own. */
const menuWords = new Set(
  (
    'pack|key items|key item|tools|weapons|weapon|armor|armour|materials|' +
    'consumables|supplies|equipment|equip|equipped|gear|magic|spells|spell|skills|skill|abilities|ability|' +
    'powers|status|stats|party|members|characters|character|people|friends|allies|map|world map|area map|' +
    'locations|location|places|areas|area|journal|quests|quest|log|files|documents|options|settings|system|' +
    'config|save|load|quit|exit|back|cancel|close|return|use|drop|discard|examine|inspect|combine|sort|' +
    'select|confirm|ok|yes|no|next|previous|menu|pause|all|new|money|gold|gil|time|play time|level|exp|hp|mp|' +
    'items|inventory|bag|backpack|item|formation|order|details|info|description|give|throw|trade|sell|buy|' +
    'どうぐ|道具|もちもの|持ち物|アイテム|そうび|装備|まほう|魔法|じゅもん|つよさ|ステータス|セーブ|ロード|' +
    'configuration|quick save|optimal|optimize|auto equip|remove|remove all|unequip|empty|none|r hand|l hand|' +
    'right hand|left hand|main hand|off hand|hand|hands|head|body|torso|waist|arms|legs|feet|accessory|accessories|relic|relics|' +
    'shop|craft|crafting|upgrade|collection|bestiary|codex|glossary|tutorial|help|title screen|' +
    'オプション|設定|戻る|もどる|決定|キャンセル|ならびかえ|整理|つかう|使う|すてる|捨てる|メニュー|マップ|' +
    '地図|だいじなもの|大事なもの|貴重品|武器|防具|仲間|なかま'
  ).split('|'),
);

/** Where something is worn. An equipment screen has one over or beside each thing, so these are no buttons. */
const slotWords = new Set(
  (
    'weapon|armor|armour|shield|helmet|accessory|accessories|relic|relics|r hand|l hand|right hand|left hand|' +
    'main hand|off hand|hand|hands|head|body|torso|waist|arms|legs|feet|武器|防具'
  ).split('|'),
);

/**
 * Text without capitals and signs, to compare names. "ー" stays, because it makes a sound long in Japanese
 * and is not a sign there.
 */
const plain = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}ー]+/gu, ' ')
    .trim();

/** Menus are often read without the space, as in "RemoveAll". */
const closed = (text: string) => plain(text).replace(/ /g, '');
const closedMenuWords = new Set([...menuWords].map(closed));
/** "R. Hand (Main)" without what is in brackets. */
const beforeBracket = (text: string) => text.replace(/(?<=\S)\s*[(（][^)）]*[)）]$/, '');
const isMenuWord = (text: string) =>
  closedMenuWords.has(closed(text)) || closedMenuWords.has(closed(beforeBracket(text)));

const isJapanese = (text: string) => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(text);

/** "Items Magic" in one line, when another heading is beside it. "Magic Armor" alone can be a thing. */
const isMenuBar = (line: Line, lines: Line[]) =>
  plain(line.text)
    .split(' ')
    .every((word) => menuWords.has(word)) &&
  lines.some((other) => other !== line && inRow(line, other) && isMenuWord(other.text));

/** The heading on top, also when one letter of it was read wrong. */
const isHeading = (line: Line, lines: Line[]) => {
  const words = [...plain(line.text)];
  return (
    words.length >= 3 &&
    lines.every(({ y }) => y >= line.y - line.height) &&
    [...menuWords].some((word) => word.length >= 3 && word[0] === words[0] && changes(words, [...word]) <= 1)
  );
};

/** Such as "HP 312/340" or "Lv 24". */
const statWords = 'lv|lvl|level|hp|mp|sp|ap|tp|pp|exp|xp|atk|def|str|int|agi|dex|vit|luk|spd|rank';
/** What a character is measured by. */
const statNames = new Set(
  (
    'attack|attack power|defense|defence|magic|magic attack|magic defense|magic defence|magic power|magic evasion|' +
    'accuracy|evasion|strength|agility|stamina|intellect|intelligence|spirit|speed|luck|vitality|dexterity|' +
    'wisdom|mind|charisma|endurance|faith|arcane|weight|damage|armor|armour|critical|crit rate|resistance|' +
    'poise|balance|health|mana|攻撃力|防御力|守備力|魔力|素早さ|すばやさ|ちから|みのまもり|命中率|回避率|知性|精神|体力|運'
  )
    .split('|')
    .map(closed),
);
/** Also with one letter of a long one read wrong. */
const isStatWord = (word: string) =>
  statNames.has(word) ||
  (word.length >= 7 && [...statNames].some((name) => name.length >= 7 && changes([...word], [...name]) <= 1));
/** "Attack 68", "Attack" and "Attack +12 Accuracy +7". "Sword +1" is a thing. */
const isStatName = (text: string) =>
  isStatWord(closed(text.replace(/[\d+%/ .-]+$/, ''))) || (text.match(/[+＋-]\s*\d/g) ?? []).length > 1;

const isStat = (text: string) =>
  isStatName(text) ||
  new RegExp(`^(${statWords})(?![a-z])\\.?\\s*[\\d?%]`, 'i').test(text) ||
  /^[\d?]+\s*[/:%]\s*[\d?]*$/.test(text) ||
  /^\?+$/.test(text);
const statAtEnd = new RegExp(`\\s+(${statWords})\\b\\.?\\s*[\\d?][\\d?/ ]*$`, 'i');

/** "[A] Use", also when a bracket was read as another letter. */
/** Some games mark what is worn, as in "[E] Iron Sword". One alone is more likely the E key. */
const wornMark = /^\s*[[(［（]\s*E\s*[\])］）]\s*(?=\S)|(?<=\S)\s*[[(［（]\s*E\s*[\])］）]\s*$/;
const withoutWornMarks = (lines: ScreenLine[]): ScreenLine[] =>
  lines.filter(({ tries }) => wornMark.test(tries[0])).length < 2
    ? lines
    : lines.map((line) => ({ ...line, tries: line.tries.map((text) => text.replace(wornMark, '')) }));

const isButton = (text: string) => /[[(［（「][A-Z][A-Z0-9]?[\])］）」]/.test(text);

const isSentence = (text: string) =>
  /[.!?。！？]$/.test(text.replace(/\.{2,}$/, '')) ||
  (isJapanese(text) ? text.length > 14 : text.split(/\s+/).length > 6);

/** Letters of two alphabets in one word mean the phone was guessing. */
const isMixedUp = (text: string) =>
  /\p{Script=Latin}/u.test(text) && /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}]/u.test(text);

/** Without the hand that points at it, a bullet, or the dots that lead to a number. */
const tidy = (text: string) =>
  text
    .normalize('NFC')
    .replace(/^[^\p{L}\p{N}"'“‘「『(¿¡]+/u, '')
    // One letter and a comma was an icon.
    .replace(/^[\p{L}\p{N}][,;:]\s+(?=\p{L})/u, '')
    .replace(/[\s.·…_|:：,-]+$/u, '')
    .replace(/\s+/g, ' ');

const digits = '[\\dlI|OoＯ０-９]{1,4}';
const toNumber = (read: string) => {
  const number = Number(read.normalize('NFKC').replace(/[lI|]/g, '1').replace(/[Oo]/g, '0'));
  return Number.isInteger(number) ? number : null;
};

type Counted = { name: string; amount: number | null; isGuess: boolean };

/** "Potion x3", "Potion ×3", "Potion (3)" and "3x Potion". */
function withTimes(text: string): Counted | null {
  const found =
    text.match(
      new RegExp(`^(.*[^\\s.·…])[\\s.·…]*(?:[×✕*＊]|(?<=[\\s.·…])[xXｘХх])\\s*(${digits})\\W*$`, 'u'),
    ) ?? text.match(/^(.*\S)\s*[(（]\s*[x×]?(\d{1,4})\s*[)）]$/);
  if (found) return { name: found[1], amount: toNumber(found[2]), isGuess: false };
  const before = text.match(/^(\d{1,4})\s*[x×]\s+(\S.*)$/i);
  return before && { name: before[2], amount: toNumber(before[1]), isGuess: false };
}

/** A line that is only an amount, such as "x3" or "12". "3/99" is 3 of the most there can be. */
function onlyAmount(text: string): number | null {
  const found = text.trim().match(/^[x×✕*ｘXХх:：]?\s*(\d{1,4}|(?<=[x×✕*ｘX]\s*)[lI|])(?:\s*\/\s*\d+)?$/);
  return found && toNumber(found[1]);
}

/** Finds the amount in the words, in the way this screen writes amounts. */
function countIn(line: Line, usesTimes: boolean, endsInNumbers: boolean): Counted {
  const { text } = line;
  const times = withTimes(text);
  if (times) return times;
  const last = text.match(/^(.*\S)[\s.·…]+(\d{1,4})$/u);
  if (!last) return { name: text, amount: null, isGuess: false };
  if (usesTimes) {
    const other = line.tries.slice(1).map(withTimes).find(Boolean);
    if (other) return { ...other, name: last[1], isGuess: true };
    // A blurred x looks like a 1 or a 2 in front of the amount.
    if (/^[12]\d+$/.test(last[2])) {
      return { name: last[1], amount: Number(last[2].slice(1)), isGuess: true };
    }
  } else if (endsInNumbers) {
    return { name: last[1], amount: Number(last[2]), isGuess: false };
  }
  // "Potion 2" can be a name too.
  return { name: text, amount: null, isGuess: false };
}

const strayLetter = /^[\p{L}\p{N}][,.;:'’]?\s+(?=\p{L})/u;
/**
 * A small picture in front of a name is often read as a letter, as in "T Tin Coat". The names around it then
 * start further in. "X Attack" starts where the others do, so it keeps its X.
 */
function withoutIcons(lines: Line[]): Line[] {
  return lines.map((line) => {
    if (!strayLetter.test(line.text)) return line;
    const starts = lines
      .filter(
        (other) =>
          other !== line && /\p{L}{2}/u.test(other.text) && Math.abs(other.y - line.y) < line.height * 8,
      )
      .map(({ left }) => (left - line.left) / line.height);
    const further = starts.filter((start) => start >= 0.4 && start < 2.6);
    // The frame of a name can have its icon in it too, so one that starts further in is enough.
    if (further.length === 0) return line;
    const start = median(further);
    const tries = line.tries.map((text) => text.replace(strayLetter, ''));
    return { ...line, text: tries[0], tries, left: line.left + start * line.height };
  });
}

const inRow = (a: Line, b: Line) => Math.abs(a.y - b.y) < Math.max(a.height, b.height) * 0.6;
/**
 * Do two lines belong under each other? Either their left sides or their middles line up, give or take most
 * of the height of a letter.
 */
const inColumn = (a: Line, b: Line) => {
  const room = Math.max(a.height, b.height);
  return (
    Math.abs(a.left - b.left) < room * 0.8 || Math.abs(a.left + a.right - b.left - b.right) / 2 < room * 0.8
  );
};

type Name = Line & Counted & { about: string | null };

/** The next line under this one in its column, and how far down it is, in heights of a letter. */
function under<T extends Line>(line: T, all: T[]): { next: T; gap: number } | null {
  const [next] = all
    .filter((other) => other !== line && other.y > line.y && !inRow(line, other) && inColumn(line, other))
    .sort((a, b) => a.y - b.y);
  return next ? { next, gap: (next.y - line.y) / ((next.height + line.height) / 2) } : null;
}

const goesOn = /(?:^|\s)(?:of|the|to|and|for|in|with|a|an|from|&)$|[-,]$/i;
/** Lines of one name are this close, in heights of a letter. Most lists have more room between them. */
const tight = 1.45;
const mostLines = 3;

/** Puts names and sentences that take more than one line back together. */
function joinWrapped(names: Name[], amounts: Line[]): Name[] {
  const height = median(names.map((name) => name.height));
  /** Puts lines together that belong to one name. `goes` says whether the next line still belongs. */
  const chain = (goes: (last: Name, next: Name, gap: number, text: string) => boolean) => {
    const taken = new Set<Name>();
    return [...names]
      .sort((a, b) => a.y - b.y)
      .flatMap((first) => {
        if (taken.has(first)) return [];
        const lines = [first];
        for (;;) {
          const last = lines[lines.length - 1];
          const next = under(last, names)?.next;
          const gap = next ? (next.y - last.y) / height : 0;
          const text = joinWords(lines);
          if (!next || taken.has(next) || last.amount !== null || !goes(last, next, gap, text)) break;
          lines.push(next);
          taken.add(next);
        }
        return [lines];
      });
  };
  // Some games leave as little room between two names. Many in a row, or an amount on each, give that away.
  const hasOwnAmount = (name: Name) => name.amount !== null || amounts.some((amount) => inRow(name, amount));
  const isList =
    names.some((name) => {
      const below = under(name, names);
      return below && (below.next.y - name.y) / height < tight && hasOwnAmount(name);
    }) ||
    chain((_, __, gap) => gap < tight).some(
      (lines) => lines.length > mostLines && !isSentence(joinWords(lines)),
    );
  return chain((last, next, gap, text) => {
    if (isSentence(text) && gap < tight * 1.1) return true;
    if (goesOn.test(last.name) || /^\p{Ll}/u.test(next.name)) return gap < tight * 1.3;
    return !isList && gap < tight;
  }).map((lines) => {
    const last = lines[lines.length - 1];
    return {
      ...lines[0],
      name: joinWords(lines),
      amount: last.amount,
      isGuess: last.isGuess,
      isBlurry: lines.some(({ isBlurry }) => isBlurry),
      left: Math.min(...lines.map(({ left }) => left)),
      right: Math.max(...lines.map(({ right }) => right)),
      y: (lines[0].y + last.y) / 2,
    };
  });
}

const joinWords = (lines: Name[]) => lines.map(({ name }) => name).join(isJapanese(lines[0].name) ? '' : ' ');

/** Gives an amount that stands alone to the name it belongs with: left of it, or else right, or above. */
function placeAmounts(names: Name[], amounts: (Line & { amount: number })[]) {
  for (const number of amounts) {
    const free = names.filter(({ amount }) => amount === null);
    const row = free.filter((name) => inRow(name, number));
    const [before] = row.filter(({ right }) => right <= number.left).sort((a, b) => b.right - a.right);
    const [after] = row.filter(({ left }) => left >= number.right).sort((a, b) => a.left - b.left);
    const [near] = free
      .filter(
        (name) =>
          Math.abs(name.y - number.y) < number.height * 2.2 &&
          number.left < name.right + number.height &&
          number.right > name.left - number.height,
      )
      .sort((a, b) => Math.abs(a.y - number.y) - Math.abs(b.y - number.y));
    const owner = before ?? after ?? near;
    if (owner) owner.amount = number.amount;
  }
}

/** Two columns that nearly touch are read as one line, as in ": 1 Willow Staff". */
function splitColumns(line: ScreenLine): ScreenLine[] {
  const found = line.tries[0].match(/^([:：×]\s*\d{1,4})\s+(\p{L}.*)$/u);
  if (!found) return [line];
  const [ax, ay, bx, by, cx, cy, dx, dy] = line.corners;
  // Letters are about as wide as each other, which is close enough to tell the columns apart.
  const cut = (share: number) => {
    const [topX, topY] = [ax + (bx - ax) * share, ay + (by - ay) * share];
    return [topX, topY, dx + (cx - dx) * share, dy + (cy - dy) * share];
  };
  const { length } = line.tries[0];
  const [endX, endY, endLowX, endLowY] = cut(found[1].length / length);
  const [startX, startY, startLowX, startLowY] = cut((length - found[2].length) / length);
  return [
    { ...line, tries: [found[1]], corners: [ax, ay, endX, endY, endLowX, endLowY, dx, dy] },
    { ...line, tries: [found[2]], corners: [startX, startY, bx, by, cx, cy, startLowX, startLowY] },
  ];
}

/** The names on the screen, from top to bottom, with the ones that look like something else after them. */
export function namesOnScreen(read: ScreenLine[], kind: ScreenKind): ScreenName[] {
  const counts = kind === 'item';
  const clear = read.filter(({ tries }) => tries[0]?.trim());
  const lines = withoutIcons(straighten((counts ? withoutWornMarks(clear) : clear).flatMap(splitColumns)));
  const usesTimes = lines.some(({ text }) => withTimes(text) || /^[x×]\s*\d/i.test(text));
  const endsInNumbers =
    lines.filter(({ text }) => /\p{L}.*[\s.·…]\d{1,4}$/u.test(text) && !isStat(text)).length >= 3;

  const names: Name[] = [];
  const amounts: (Line & { amount: number })[] = [];
  const stats: Line[] = [];
  const others: ScreenName[] = [];
  const leaveOut = (name: string) =>
    others.push({
      name,
      amount: null,
      isGuess: false,
      isBlurry: false,
      about: null,
      isLikely: false,
    });
  for (const line of lines) {
    const amount = onlyAmount(line.text);
    if (amount !== null) {
      if (counts) amounts.push({ ...line, amount });
    } else if (isStat(line.text)) {
      stats.push(line);
      // Some games have a skill or an item with such a name, so it can still be ticked.
      if (isStatName(line.text)) leaveOut(line.text);
    } else {
      const text = line.text.replace(statAtEnd, '');
      if (text !== line.text) stats.push(line);
      const counted = counts
        ? countIn({ ...line, text }, usesTimes, endsInNumbers)
        : { name: text, amount: null, isGuess: false };
      // A full stop tells a sentence from a name, so it stays until the lines are joined.
      const name = /[^.][.]$/.test(counted.name) ? `${tidy(counted.name)}.` : tidy(counted.name);
      if (!/\p{L}/u.test(name) || (name.length === 1 && !isJapanese(name))) continue;
      const isWrong =
        isButton(line.text) ||
        isMixedUp(name) ||
        isMenuWord(name) ||
        isMenuBar(line, lines) ||
        isHeading(line, lines);
      if (isWrong) leaveOut(isButton(line.text) ? line.text : name);
      else names.push({ ...line, ...counted, name, about: null });
    }
  }

  let found = joinWrapped(names, amounts);
  // A number belongs to the words left of it, and then it isn't an amount when those are a stat or a button.
  const isAmount = (number: Line) => {
    const [before] = lines
      .filter((line) => /\p{L}/u.test(line.text) && inRow(line, number) && line.right <= number.left)
      .sort((a, b) => b.right - a.right);
    return !before || !(isStat(before.text) || isMenuWord(before.text));
  };
  placeAmounts(
    found.filter(({ name }) => !isSentence(name)),
    amounts.filter(isAmount),
  );

  // The one that is picked shows again beside the list, with what the game says about it.
  const words = found.filter(({ name }) => isSentence(name));
  found = found.filter((item) => !words.includes(item));
  const heading = (sentence: Name) =>
    found
      .filter((name) => name.y < sentence.y && inColumn(name, sentence))
      .sort((a, b) => b.y - a.y)
      .find(
        (name, index) =>
          index === 0 &&
          (found.length === 1 || found.some((other) => other !== name && isSameName(other.name, name.name))),
      );
  for (const sentence of words) {
    const title = heading(sentence);
    const owner =
      title && (found.find((other) => other !== title && isSameName(other.name, title.name)) ?? title);
    if (owner && !owner.about) owner.about = sentence.name;
    else leaveOut(sentence.name);
  }

  const gap = median(found.flatMap((name) => under(name, found)?.gap ?? []));
  const hasNeighbor = (name: Name) =>
    found.some((other) =>
      [under(name, found), under(other, found)].some(
        (step, index) => step && step.gap < gap * 1.7 && (index === 0 || step.next === name),
      ),
    );
  // Names come in lists. What stands by itself is a heading, or the one the screen is about.
  const listed = found.filter((name) => name.amount !== null || hasNeighbor(name));
  const isAlone = (name: Name) =>
    found.length >= 4 &&
    listed.length > 0 &&
    !listed.includes(name) &&
    !listed.some((other) => inRow(other, name));
  /** In a column of buttons, such as the menu at the side, the ones with unusual names are buttons too. */
  const isInMenu = (name: Name) => {
    const column = lines.filter((line) => Math.abs(line.left - name.left) < name.height * 0.8);
    const buttons = column.filter(
      ({ text }) => isMenuWord(text) && !slotWords.has(plain(beforeBracket(text))),
    ).length;
    return name.amount === null && buttons >= 2 && buttons > column.length / 2;
  };
  // Beside levels and health, only the first words of a row are somebody's name.
  const isBesideName = (name: Name) =>
    kind === 'person' &&
    stats.length > 1 &&
    found.some((other) => other !== name && inRow(other, name) && other.right < name.left);

  const seemsRight = (name: Name) => !isAlone(name) && !isInMenu(name) && !isBesideName(name);

  const result: ScreenName[] = [];
  for (const item of [...found].sort((a, b) => (inRow(a, b) ? a.left - b.left : a.y - b.y))) {
    const twin = result.find(({ name }) => isSameName(name, item.name));
    if (twin) {
      twin.isLikely ||= seemsRight(item);
      twin.amount ??= item.amount;
      twin.about ??= item.about;
      continue;
    }
    const { name, amount, isGuess, about, isBlurry } = item;
    result.push({
      name,
      amount,
      isGuess,
      isBlurry,
      about,
      isLikely: seemsRight(item),
    });
  }
  return [
    ...result.filter(({ isLikely }) => isLikely),
    ...result.filter(({ isLikely }) => !isLikely),
    ...others.filter(({ name }, index) => others.findIndex((other) => other.name === name) === index),
  ];
}

/**
 * The names in the parts the player picked. Each part is a list of its own. The words around them stay
 * reachable, as words that are probably no names.
 */
export function namesInParts(parts: ScreenLine[][], around: ScreenLine[], kind: ScreenKind): ScreenName[] {
  const all: ScreenName[] = [];
  const add = (name: ScreenName) => {
    const twin = all.find((other) => isSameName(other.name, name.name));
    if (!twin) return void all.push({ ...name });
    twin.isLikely ||= name.isLikely;
    twin.amount ??= name.amount;
    twin.about ??= name.about;
  };
  for (const part of parts) namesOnScreen(part, kind).forEach(add);
  for (const name of namesOnScreen(around, kind)) {
    if (!all.some((other) => isSameName(other.name, name.name))) all.push({ ...name, isLikely: false });
  }
  return [...all.filter(({ isLikely }) => isLikely), ...all.filter(({ isLikely }) => !isLikely)];
}

/** True when so much was a guess that a closer picture would help. */
export const isHardToRead = (names: ScreenName[]) => {
  const likely = names.filter(({ isLikely }) => isLikely);
  return likely.length > 0 && likely.filter(({ isBlurry }) => isBlurry).length > likely.length / 2;
};

/** Ignores case, accents, letter width, spaces and marks, which the phone often reads wrong. */
const bare = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}ー]+/gu, '');

export const isSameName = (a: string, b: string) => bare(a) !== '' && bare(a) === bare(b);

/** Letters that look alike become one. */
const blurred = (name: string) =>
  bare(name)
    .replace(/rn/g, 'm')
    .replace(/[l1|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/5/g, 's')
    .replace(/8/g, 'b');

/** How many letters have to change to get from one to the other. */
function changes(a: string[], b: string[]): number {
  let row = b.map((_, index) => index + 1);
  a.forEach((letter, i) => {
    let corner = i;
    const next: number[] = [];
    b.forEach((other, j) => {
      const above = row[j];
      const before = j > 0 ? next[j - 1] : i + 1;
      next.push(Math.min(above + 1, before + 1, corner + (letter === other ? 0 : 1)));
      corner = above;
    });
    row = next;
  });
  return row[b.length - 1] ?? a.length;
}

/** The number or Roman numeral a name ends in. "Potion II" and "Potion III" are two things. */
const numberOf = (name: string) =>
  name
    .normalize('NFKC')
    .match(/(?:\d+|\s[IVX]+|\s[A-Z])$/)?.[0]
    .trim() ?? '';

/** Probably the same one, read or typed a little differently. */
export function isLikeName(a: string, b: string): boolean {
  if (isSameName(a, b)) return true;
  if (numberOf(a) !== numberOf(b)) return false;
  const [first, second] = [blurred(a), blurred(b)];
  if (first === second) return true;
  const [one, two] = [[...first], [...second]];
  const length = Math.min(one.length, two.length);
  const most = isJapanese(a) ? (length >= 4 ? 1 : 0) : length >= 10 ? 2 : length >= 5 ? 1 : 0;
  return most > 0 && Math.abs(one.length - two.length) <= most && changes(one, two) <= most;
}

export type Known = { id: string; names: string[] };
/** Whether the journal has it already. `like` has to be asked, because two names can be that close. */
type Match<T> = { is: 'new' } | { is: 'same' | 'like'; known: T };

/** Is this name in the journal already? "Like" is close enough to ask about, such as one misread letter. */
export function findKnown<T extends Known>(name: string, known: T[]): Match<T> {
  const same = known.find(({ names }) => names.some((other) => isSameName(other, name)));
  if (same) return { is: 'same', known: same };
  const like = known.find(({ names }) => names.some((other) => isLikeName(other, name)));
  return like ? { is: 'like', known: like } : { is: 'new' };
}
