/**
 * What people say for things that are written short: money, dates, units and the like. The page keeps
 * showing what is written, and every voice gets the words from here. Each word stays by itself, so the light
 * still knows where the voice is.
 *
 * It is made for notes about games: "2B" is someone, "3/5" is a count and "L" is a button.
 */

const months = 'January February March April May June July August September October November December'.split(
  ' ',
);

const coins: Record<string, { one: string; many: string; part: string; parts: string }> = {
  $: { one: 'dollar', many: 'dollars', part: 'cent', parts: 'cents' },
  '€': { one: 'euro', many: 'euros', part: 'cent', parts: 'cents' },
  '£': { one: 'pound', many: 'pounds', part: 'penny', parts: 'pence' },
};
const sizes: Record<string, string> = {
  k: 'thousand',
  m: 'million',
  mn: 'million',
  b: 'billion',
  bn: 'billion',
  t: 'trillion',
};

/** One and many. A capital letter counts, because "MB" isn't "mb" and "5G" isn't five grams. */
const units: Record<string, [string, string]> = {
  mm: ['millimeter', 'millimeters'],
  cm: ['centimeter', 'centimeters'],
  m: ['meter', 'meters'],
  km: ['kilometer', 'kilometers'],
  mg: ['milligram', 'milligrams'],
  kg: ['kilogram', 'kilograms'],
  ml: ['milliliter', 'milliliters'],
  mL: ['milliliter', 'milliliters'],
  ft: ['foot', 'feet'],
  mi: ['mile', 'miles'],
  yd: ['yard', 'yards'],
  lb: ['pound', 'pounds'],
  lbs: ['pound', 'pounds'],
  oz: ['ounce', 'ounces'],
  mph: ['mile per hour', 'miles per hour'],
  'km/h': ['kilometer per hour', 'kilometers per hour'],
  kph: ['kilometer per hour', 'kilometers per hour'],
  'm/s': ['meter per second', 'meters per second'],
  KB: ['kilobyte', 'kilobytes'],
  kB: ['kilobyte', 'kilobytes'],
  MB: ['megabyte', 'megabytes'],
  GB: ['gigabyte', 'gigabytes'],
  TB: ['terabyte', 'terabytes'],
  'MB/s': ['megabyte per second', 'megabytes per second'],
  'GB/s': ['gigabyte per second', 'gigabytes per second'],
  Hz: ['hertz', 'hertz'],
  kHz: ['kilohertz', 'kilohertz'],
  MHz: ['megahertz', 'megahertz'],
  GHz: ['gigahertz', 'gigahertz'],
  kW: ['kilowatt', 'kilowatts'],
  kWh: ['kilowatt hour', 'kilowatt hours'],
  ms: ['millisecond', 'milliseconds'],
  sec: ['second', 'seconds'],
  secs: ['second', 'seconds'],
  min: ['minute', 'minutes'],
  mins: ['minute', 'minutes'],
  h: ['hour', 'hours'],
  hr: ['hour', 'hours'],
  hrs: ['hour', 'hours'],
  '°': ['degree', 'degrees'],
  '°C': ['degree Celsius', 'degrees Celsius'],
  '°F': ['degree Fahrenheit', 'degrees Fahrenheit'],
};
const unitNames = Object.keys(units)
  .sort((a, b) => b.length - a.length)
  .join('|');

const fractions: Record<string, string> = {
  '½': 'one half',
  '⅓': 'one third',
  '⅔': 'two thirds',
  '¼': 'one quarter',
  '¾': 'three quarters',
};

/** Said as written here wherever they stand. */
const short: Record<string, string> = {
  'e.g.': 'for example',
  'i.e.': 'that is',
  'approx.': 'approximately',
  lvl: 'level',
  'lvl.': 'level',
  'w/': 'with',
  'w/o': 'without',
  'and/or': 'and or',
  '24/7': '24 7',
  '50/50': '50 50',
  '=': 'equals',
  '≈': 'about',
  '+': 'plus',
  '&': 'and',
};
/** Said this way only before a number, as in "Fig. 3". */
const beforeNumber: Record<string, string> = {
  'no.': 'number',
  'nos.': 'numbers',
  'fig.': 'figure',
  'figs.': 'figures',
  'p.': 'page',
  'pp.': 'pages',
  'vol.': 'volume',
  'ch.': 'chapter',
  'sec.': 'section',
  'eq.': 'equation',
  lv: 'level',
  'lv.': 'level',
};
const signs: Record<string, string> = { '+': 'plus', '#': 'number', '-': 'minus', '−': 'minus' };
const tens = 'twenties thirties forties fifties sixties seventies eighties nineties'.split(' ');

const number = String.raw`\d{1,3}(?:,\d{3})+|\d+`;
const isOne = (amount: string) => amount === '1';
const digits = (text: string) => [...text.replace(/\D/g, '')].join(' ');

function dateWords(month: number, day: number, year: string): string | null {
  // More than 12 can't be a month, so then the day came first.
  if (month > 12) [month, day] = [day, month];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const last = day % 10;
  const isTeen = day > 10 && day < 14;
  const ending = isTeen ? 'th' : (['th', 'st', 'nd', 'rd'][last] ?? 'th');
  return `${months[month - 1]} ${day}${ending} ${year.length === 2 ? `20${year}` : year}`;
}

function moneyWords(sign: string, amount: string, part: string | undefined, size?: string): string {
  const { one, many, part: cent, parts } = coins[sign];
  if (size) return `${amount}${part ? `.${part}` : ''} ${size} ${many}`;
  if (part && part.length !== 2) return `${amount}.${part} ${many}`;
  const small = part && part !== '00' ? `${Number(part)} ${isOne(String(Number(part))) ? cent : parts}` : '';
  if (small && /^0+$/.test(amount)) return small;
  return `${amount} ${isOne(amount) ? one : many}${small ? ` and ${small}` : ''}`;
}

/** What stands around a word and isn't part of it, such as brackets and a comma. */
const around = /^([("“‘'[]*)(.*?)([)"”’'\],;:.!?…]*)$/su;
/** The mark that the voice should still hear after a word that was replaced. */
const heard = (tail: string) => /[.!?…]/.exec(tail)?.[0] ?? /[,;:]/.exec(tail)?.[0] ?? (tail ? ',' : '');

const counted = (unit: string) => (amount: string) => `${amount} ${units[unit][isOne(amount) ? 0 : 1]}`;
const [hoursWords, minutesWords, secondsWords] = [counted('h'), counted('min'), counted('sec')];

/** One word by itself, without what stands around it. Null when it is said as it is written. */
function coreWords(core: string): string | null {
  let found: RegExpExecArray | null;
  if (Object.hasOwn(fractions, core)) return fractions[core];
  if ((found = /^(\d{1,2})[/](\d{1,2})[/](\d{4}|\d\d)$/.exec(core)))
    return dateWords(Number(found[1]), Number(found[2]), found[3]);
  if ((found = /^(\d{4})-(\d\d)-(\d\d)$/.exec(core)))
    return dateWords(Number(found[2]), Number(found[3]), found[1]);
  // "31.12.2026", and "1.2.3" for a version, whose dots are no ends of sentences.
  if ((found = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(core)))
    return dateWords(Number(found[2]), Number(found[1]), found[3]);
  if (/^v?\d+(?:\.\d+){2,}$/i.test(core)) return core.replaceAll('.', ' point ');
  // How long it took, and the shape of a screen. "7:30" has two digits at its end and is a time.
  if ((found = /^(\d+)h(\d+)(?:m|min)?$/.exec(core)))
    return `${hoursWords(found[1])} ${minutesWords(found[2])}`;
  if ((found = /^(\d+)m(\d+)s$/.exec(core))) return `${minutesWords(found[1])} ${secondsWords(found[2])}`;
  if ((found = /^(\d+):(\d)$/.exec(core))) return `${found[1]} to ${found[2]}`;
  // "New Game+"
  if ((found = /^([\p{L}\d]*\p{L})(\+{1,2})$/u.exec(core))) return found[1] + ' plus'.repeat(found[2].length);
  if ((found = /^(?:\+?1-)?(?:\d{3}-)?\d{3}-\d{4}$/.exec(core)))
    return core.replace('+', '').split('-').map(digits).join(', ');
  if ((found = new RegExp(String.raw`^([$€£])(${number})[-–][$€£]?(${number})$`).exec(core)))
    return `${found[2]} to ${found[3]} ${coins[found[1]].many}`;
  if ((found = new RegExp(String.raw`^([$€£])(${number})(?:\.(\d+))?(k|m|mn|bn?|t)?$`, 'i').exec(core)))
    return moneyWords(found[1], found[2], found[3], sizes[found[4]?.toLowerCase()]);
  if ((found = new RegExp(String.raw`^(${number})(?:[.,](\d\d))?([$€£])$`).exec(core)))
    return moneyWords(found[3], found[1], found[2]);
  if ((found = /^(\d{1,2}(?::\d\d)?)([ap])\.?m$/i.exec(core)))
    return `${found[1]} ${found[2].toUpperCase()} M`;
  if ((found = new RegExp(String.raw`^((?:${number})(?:\.\d+)?)(${unitNames})$`).exec(core)))
    return `${found[1]} ${units[found[2]][isOne(found[1]) ? 0 : 1]}`;
  // "1.5M" is a number, and "2B" and "3M" are names.
  if ((found = /^(\d+(?:\.\d+)?)([Kk])$|^(\d+\.\d+)([MB])$/.exec(core)) && !/^[248]K$/.test(core))
    return `${found[1] ?? found[3]} ${sizes[(found[2] ?? found[4]).toLowerCase()]}`;
  if ((found = /^(\d+)\/(\d+)$/.exec(core))) return `${found[1]} out of ${found[2]}`;
  if ((found = /^lvl?\.?(\d+)$/i.exec(core))) return `level ${found[1]}`;
  if ((found = /^[x×](\d+)$/i.exec(core))) return `times ${found[1]}`;
  if ((found = /^(\d+)[x×]$/i.exec(core))) return `${found[1]} times`;
  if ((found = /^([+#\-−])(\d[\d.,]*%?)$/.exec(core))) return `${signs[found[1]]} ${found[2]}`;
  if ((found = /^['’]?(\d\d)?([2-9])0['’]?s$/.exec(core))) {
    const decade = tens[Number(found[2]) - 2];
    return found[1] ? `${found[1]} ${decade}` : decade;
  }
  // "U.S." and "J." are letters, and their dots are no ends of sentences.
  if (/^(?:\p{L}\.)*\p{L}\.?$/u.test(core) && core.includes('.'))
    return core
      .replace(/\.(?=\p{L})/gu, ' ')
      .replace('.', '')
      .toUpperCase();
  // The dot in "example.com" is said.
  if (/\p{L}\.\p{L}/u.test(core)) return core.replace(/(?<=\p{L})\.(?=\p{L})/gu, ' dot ');
  return null;
}

/** What comes before the name of a button, or before a place or a kind that is called by a letter. */
const pressing =
  /^\W*(?:press|hold|tap|push|use|hit|button|release|mash|then|and|or|take|turn|click|plan|floor|room|door|area|zone|route|rank|grade|class|type|team|option|part|key|block|vitamin)/i;

/** What is said for each of these words. There are always as many as came in. */
export function sayWords(words: string[]): string[] {
  const said = [...words];
  const startsWithNumber = (at: number) => /^[("“[]*[$€£]?\d/.test(words[at] ?? '');
  words.forEach((word, at) => {
    if (!word) return;
    const [, lead, core, tail] = around.exec(word)!;
    const isLast = at === words.length - 1;
    const put = (text: string, after = heard(tail)) =>
      (said[at] = `${lead && /[([]/.test(lead) ? '(' : ''}${text}${after}`);

    // With their own dot, which `around` takes for the end of a sentence.
    const dotted = tail.startsWith('.') ? `${core}.` : core;
    const low = dotted.toLowerCase();
    const after = heard(dotted === core ? tail : tail.slice(1));
    if (Object.hasOwn(short, low)) return void put(short[low], after);
    if (Object.hasOwn(beforeNumber, low) && startsWithNumber(at + 1))
      return void put(beforeNumber[low], after);
    if (low === 'etc.') return void put('et cetera', after || (isLast ? '.' : ''));
    if (low === 'vs.' || low === 'vs') return void put('versus', after);
    if (dotted === 'Dr.' || dotted === 'St.') {
      const isName = /^\p{Lu}\p{Ll}/u.test(words[at + 1] ?? '');
      const isStreet = /^\p{Lu}/u.test(words[at - 1] ?? '') && !/[,.;:]$/.test(words[at - 1]) && !isName;
      if (dotted === 'Dr.') put(isStreet ? 'Drive' : 'Doctor', isStreet && isLast ? '.' : after);
      else put(isStreet ? 'Street' : 'Saint', isStreet && isLast ? '.' : after);
      return;
    }

    // Signs that stand between two numbers: "3 / 5" and "50 %".
    if (/\d$/.test(words[at - 1] ?? '')) {
      if (word === '/' && startsWithNumber(at + 1)) return void (said[at] = 'out of');
      if (core === '%') return void put('percent');
    }

    // Two words that only make sense together: "10 cm", "$3.5 million" and "(555) 555-0123".
    const before = around.exec(words[at - 1] ?? '')!;
    const unit = Object.hasOwn(units, core) ? units[core] : null;
    if (unit && new RegExp(String.raw`^(?:${number})(?:\.\d+)?$`).test(before[2]) && !before[3])
      return void put(
        unit[isOne(before[2]) ? 0 : 1],
        tail === '.' && !isLast && !/^\p{Lu}/u.test(words[at + 1]) ? '' : heard(tail),
      );
    const size = /^(?:thousand|million|billion|trillion)$/i.test(core);
    const price = size && /^([$€£])([\d,]+(?:\.\d+)?)$/.exec(before[2]);
    if (price && !before[3]) {
      said[at - 1] = price[2];
      return void put(`${core} ${coins[price[1]].many}`);
    }
    if (/^\d{3}$/.test(core) && word.startsWith('(') && /^\d{3}-\d{4}/.test(words[at + 1] ?? ''))
      return void (said[at] = `${digits(core)},`);
    if (/^[ap]\.?m$/i.test(core) && /^\d{1,2}(?::\d\d)?$/.test(before[2]))
      return void put(`${core[0].toUpperCase()} M`, tail === '.' && !isLast ? '' : heard(tail));

    // "2h 30m" and "5m 30s" are times, and "30m" by itself is a distance.
    const minutes = /^(\d+)m$/.exec(core);
    const isTime = /^\d+h$/.test(before[2]) || /^[("“[]*\d+s\b/.test(words[at + 1] ?? '');
    if (minutes && isTime) return void put(minutesWords(minutes[1]));
    const seconds = /^(\d+)s$/.exec(core);
    if (seconds && /^\d+m$/.test(before[2])) return void put(secondsWords(seconds[1]));

    let own = coreWords(core);
    if (own !== null) {
      // "A $5 bill" is one of 5 dollar.
      if (/^(?:an?|another)$/i.test(words[at - 1] ?? '') && /^\p{Ll}/u.test(words[at + 1] ?? '') && !tail)
        own = own.replace(/\b(dollar|euro|pound|cent)s\b/g, '$1');
      // The last dot of "U.S." or "J." only counts at the end.
      const isLetters = /^(?:\p{L}\.)*\p{L}$/u.test(core) && tail.startsWith('.');
      return void put(own, isLetters ? (isLast ? '.' : heard(tail.slice(1))) : heard(tail));
    }
    // The "J." of a name. In "Press B. Then jump" the sentence is over.
    const isName = at === 0 || (/^\W*\p{Lu}/u.test(words[at - 1]) && !pressing.test(words[at - 1]));
    if (/^\p{Lu}$/u.test(core) && tail === '.' && !isLast && isName) put(core, '');
  });
  return said;
}
