/**
 * The kinds of box that things for a system came in: how large, what they were made of and what lay
 * inside. A system is one line in `kindOf`, and what isn't there gets the everyday case.
 */
import { shortPlatform } from '@/domain/games/platform';

import type { BoxSize } from './bookcase';

export type Holds = {
  /** `card` is a tiny cartridge, and `shell` a small disc in a case of its own. */
  what: 'disc' | 'cartridge' | 'card' | 'floppy' | 'shell';
  /** In millimeters. */
  width: number;
  height: number;
  /** Of the plastic it is made of. */
  shade?: 'pale' | 'dark';
};
export type BoxKind = {
  /** Wide, high and deep, in millimeters. Some are estimates. */
  size: readonly [number, number, number];
  made: 'plastic' | 'card';
  holds: Holds;
  /** Wider than high: an upright cover stands at its left, and the title beside it. */
  isWide?: boolean;
};

const disc: Holds = { what: 'disc', width: 118, height: 118 };
const card: Holds = { what: 'card', width: 28, height: 36, shade: 'dark' };

export const boxKinds = {
  /** As every box was before there were kinds. */
  everyday: { size: [135, 181, 51], made: 'plastic', holds: disc },
  /** The everyday case around a disk that is a bit higher than wide. */
  disk: { size: [135, 181, 51], made: 'plastic', holds: { what: 'floppy', width: 76, height: 90 } },
  tall: { size: [127, 178, 22], made: 'card', holds: { what: 'cartridge', width: 96, height: 108 } },
  wide: {
    size: [178, 125, 30],
    made: 'card',
    holds: { what: 'cartridge', width: 118, height: 78 },
    isWide: true,
  },
  small: {
    size: [125, 125, 25],
    made: 'card',
    holds: { what: 'cartridge', width: 57, height: 65, shade: 'pale' },
  },
  big: { size: [200, 240, 45], made: 'card', holds: { what: 'floppy', width: 90, height: 94 } },
  snap: {
    size: [133, 184, 27],
    made: 'plastic',
    holds: { what: 'cartridge', width: 100, height: 72, shade: 'dark' },
  },
  jewel: { size: [142, 125, 10], made: 'plastic', holds: disc },
  long: { size: [142, 215, 25], made: 'plastic', holds: disc },
  disc: { size: [135, 190, 15], made: 'plastic', holds: disc },
  short: { size: [135, 171.5, 13], made: 'plastic', holds: disc },
  square: { size: [135, 122, 15], made: 'plastic', holds: card },
  slim: { size: [104, 170, 10], made: 'plastic', holds: card },
  pocket: { size: [99, 168, 14], made: 'plastic', holds: { what: 'shell', width: 66, height: 68 } },
  mini: { size: [105, 135, 12], made: 'plastic', holds: card },
} as const satisfies Record<string, BoxKind>;
export type BoxKindName = keyof typeof boxKinds;

/** By the short name of a system, in small letters. */
const kindOf: Record<string, BoxKindName> = Object.fromEntries(
  Object.entries({
    tall: ['NES', 'FC', 'SFC', 'TG-16', 'Atari 2600'],
    wide: ['SNES', 'N64'],
    small: ['GB', 'GBC', 'GBA', 'VB'],
    big: ['C64'],
    disk: ['FDS'],
    snap: ['GEN', 'MD', 'SMS', 'GG'],
    jewel: ['PS1', 'DC'],
    long: ['Saturn', 'Sega CD'],
    disc: ['PS2', 'GCN', 'Xbox', 'X360', 'Wii', 'Wii U', 'PC'],
    short: ['PS3', 'PS4', 'PS5', 'XB1', 'XSX', 'XSS', 'PSVR', 'PSVR2'],
    square: ['DS', 'DSi', '3DS', 'N3DS'],
    slim: ['NS', 'NS2'],
    pocket: ['PSP'],
    mini: ['Vita'],
  } satisfies Partial<Record<BoxKindName, string[]>>).flatMap(([kind, names]) =>
    names.map((name) => [name.toLowerCase(), kind as BoxKindName]),
  ),
);

/** From then on games for a PC came in the case of a DVD, and before that in a big box. */
const pcOnDiscs = 1998;

export function boxKindOf(platform: string | null, year: number | null): BoxKindName {
  const name = platform ? shortPlatform(platform).toLowerCase() : '';
  if (name === 'pc' && year !== null && year < pcOnDiscs) return 'big';
  return Object.hasOwn(kindOf, name) ? kindOf[name] : 'everyday';
}

/** Room for one line on a spine, and for two. Thinner ones couldn't say what is in them. */
const thinnest = { oneLine: 20, twoLines: 32 };
/** Nothing is higher than this next to an everyday case, because every board is as far from the next one. */
const highest = 1.08;
export const highestBox = (width: number) =>
  Math.ceil((width / boxKinds.everyday.size[0]) * boxKinds.everyday.size[1] * highest);
const known = new Map<string, BoxSize>();

/**
 * A box on a shelf where an everyday case is `width` wide. `long` is for a title that needs two lines on its
 * spine. The same question gives the same object, so nothing is drawn again for it.
 */
export function boxSizeOf(
  kind: BoxKindName,
  width: number,
  long: (room: number) => boolean = () => false,
): BoxSize {
  const { everyday } = boxKinds;
  const [wide, high, deep] = boxKinds[kind].size;
  const scale = (width / everyday.size[0]) * Math.min(1, (everyday.size[1] * highest) / high);
  const height = Math.round(high * scale);
  const least = long(height) ? thinnest.twoLines : thinnest.oneLine;
  const depth = Math.max(least, Math.round(deep * scale));
  const key = `${kind} ${width} ${depth}`;
  const size = known.get(key) ?? { width: Math.round(wide * scale), height, depth };
  known.set(key, size);
  return size;
}
