/** The shapes the pixel player is made of. */

import {
  bodyColors,
  clothColors,
  hairColors,
  type ClothesId,
  type HairId,
  type HatId,
  type HeldId,
  type Look,
  type OutfitId,
} from './player';

/**
 * The pixel player, drawn after the owner's own picture. Everything is a shape on the head's own grid: 0 to 30
 * across, 0 to 41 down, with the head in rows 0 to 29 and hats above 0. A shape gives a color for the
 * squares it covers, and its edge gets the dark line by itself.
 */
export const artWidth = 41;
export const artHeight = 56;
export type Pose = 'stand' | 'wave' | 'cheer';
type Cells = (string | null)[][];

/** The same color, darker below 1 and lighter above it. Each part stays between 0 and 255. */
const shade = (hex: string, by: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

const line = '#17141f';
const white = '#fffdf6';
const red = '#d9414e';
const yellow = '#f8d558';
const gold = '#c98a2c';
const navy = '#465a8c';
const brown = '#8a5a3c';
const blue = '#5b8bd6';

type Shape = (x: number, y: number) => string | null | false | undefined;
/** Where the head's own grid starts in the picture. */
const left = 5;
const over = 14;

// How far in from the side the round head starts, row by row, as in the picture.
const headIn = [12, 9, 7, 5, 4, 3, 3, 2, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 5, 6, 8, 11];
const inHead = (x: number, y: number) => headIn[y] !== undefined && x >= headIn[y] && x <= 30 - headIn[y];
/**
 * Is this dot part of the body? The body is the same on both sides of column 15, so only the distance to
 * the middle counts. An arm can be left out, for a player who holds something up.
 */
const inBody = (x: number, y: number, arms = [true, true]) => {
  const d = Math.abs(x - 15);
  if (y < 29 || y > 41) return false;
  if (d > 5 && !arms[x < 15 ? 0 : 1]) return false;
  // From the bottom up: feet and legs, hips, then the shoulders, which are rounded off at the top.
  if (y >= 38) return d <= 5 && (y === 38 || d >= 1) && !(y === 41 && (d === 5 || d === 1));
  if (y >= 36) return d <= 5;
  return d <= (y === 29 ? 6 : y === 30 || y === 35 ? 7 : 8);
};
const oval = (x: number, y: number, cx: number, cy: number, rx: number, ry = rx) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
/** The head, a little larger. Hair and helmets start from it. */
const around = (x: number, y: number, by: number) => oval(x, y, 15, 14.5, 15.4 + by, 14.9 + by);
const side = (x: number) => Math.abs(x - 15);
const angle = (x: number, y: number) => Math.atan2(y - 14.5, x - 15);
const box = (x: number, y: number, x1: number, y1: number, x2: number, y2: number) =>
  x >= x1 && x <= x2 && y >= y1 && y <= y2;
const glint: Shape = (x, y) => (box(x, y, 6, 9, 7, 9) || box(x, y, 5, 10, 5, 12)) && blue;
const happyEye = [
  [-2, 15],
  [-2, 14],
  [-1, 13],
  [0, 12],
  [1, 13],
  [2, 14],
  [2, 15],
];
/** The opening of a helmet. */
const face = (x: number, y: number) => oval(x, y, 15, 16.4, 12.6, 10.6);

/** Clothes color the squares of the body, so they always follow its shape. */
type Wear = (
  x: number,
  y: number,
  part: 'arm' | 'hand' | 'top' | 'legs' | 'shoes',
  c: string,
) => string | null | undefined;
const partOf = (x: number, y: number) =>
  side(x) > 5 ? (y >= 34 ? 'hand' : 'arm') : y >= 40 ? 'shoes' : y >= 37 ? 'legs' : 'top';
const trousers = (part: string, legs = navy, shoes = brown) =>
  part === 'legs' ? legs : part === 'shoes' ? shoes : null;
const suit =
  (more: (x: number, y: number, part: string, c: string) => string | null | undefined | false): Wear =>
  (x, y, part, c) =>
    part === 'hand' ? null : more(x, y, part, c) || c;

const clothesArt: Record<ClothesId, Wear | null> = {
  none: null,
  tee: (x, y, part, c) =>
    part === 'arm' ? (y <= 32 ? c : null) : part === 'top' ? (y === 36 ? shade(c, 0.76) : c) : trousers(part),
  stripes: (x, y, part, c) => (part === 'arm' || part === 'top' ? (y % 3 === 1 ? white : c) : trousers(part)),
  scarf: (x, y, part, c) =>
    y === 30 || (y === 31 && side(x) < 7)
      ? c
      : box(x, y, 17, 32, 18, 35)
        ? shade(c, 0.8)
        : part === 'arm' || part === 'top'
          ? '#8f98b3'
          : trousers(part),
  overalls: (x, y, part, c) =>
    part === 'arm'
      ? y <= 32
        ? '#cfd8ea'
        : null
      : part === 'top'
        ? box(x, y, 14, 34, 16, 35)
          ? yellow
          : y >= 35 || (y >= 32 && side(x) <= 3) || side(x) === 3
            ? c
            : '#cfd8ea'
        : trousers(part, c),
  cape: (x, y, part, c) =>
    y === 30
      ? yellow
      : part === 'arm' || part === 'top'
        ? y === 36
          ? yellow
          : shade(c, 1.25)
        : trousers(part, shade(c, 0.7)),
};

/** A whole outfit. Skin stays the player's own, and so does hair unless a helmet covers all of it. */
type Outfit = { tint: string; hair?: 'none'; back?: Shape; dress: Wear; robe?: true; front: Shape[] };
const cape =
  (c: string, hem?: string): Shape =>
  (x, y) =>
    y >= 29 && y <= 40 && side(x) <= 6 + (y - 29) * 0.45 && (hem && y >= 38 ? hem : c);

/** Bent over at the top, with a yellow band and two stars. */
const wizardHat = (c: string): Shape[] => [
  (x, y) => {
    const middle = 15 + Math.max(0, -3 - y) ** 1.5 * 0.22;
    return (
      y >= -13 &&
      y <= 5 &&
      Math.abs(x - middle) <= (y + 14) * 0.62 &&
      (y === 2 || y === 3
        ? yellow
        : (x === 12 && y === -2) || (x === 18 && y === -5)
          ? yellow
          : x > middle + (y + 14) * 0.3
            ? shade(c, 0.76)
            : c)
    );
  },
  (x, y) => oval(x, y, 15, 5.5, 19.5, 2.6) && (y > 6 ? shade(c, 0.76) : c),
];
/**
 * A crown with a jewel in the middle. The list is how high its edge reaches, from the middle outward: the
 * tall numbers are the points.
 */
const crown =
  (jewel: string): Shape =>
  (x, y) =>
    side(x) <= 9 &&
    y <= 3 &&
    y >= [-6, -4, -2, -1, -2, -3, -4, -2, -1, -5][Math.round(side(x))] &&
    (y >= 2 ? gold : (y === 0 && (x === 15 ? jewel : side(x) === 6 && red)) || yellow);

const outfits: Record<Exclude<OutfitId, 'none'>, Outfit> = {
  farmer: {
    tint: '#4f7fd0',
    dress: (x, y, part, c) =>
      part === 'arm' || (part === 'top' && y < 35 && !(y >= 32 && side(x) <= 3) && side(x) !== 3)
        ? (x + y) % 3 === 0
          ? white
          : red
        : box(x, y, 12, 32, 12, 32) || box(x, y, 18, 32, 18, 32)
          ? yellow
          : part === 'hand'
            ? null
            : (trousers(part, c) ?? c),
    front: [
      (x, y) =>
        y < 5 &&
        oval(x, y, 15, 4, 10.5, 9.5) &&
        (y >= 1 && y <= 2 ? '#5fae62' : (x * 2 + y * 3) % 11 === 0 ? gold : yellow),
      (x, y) => oval(x, y, 15, 5.5, 19.5, 2.7) && ((x * 2 + y * 3) % 7 === 0 ? gold : yellow),
    ],
  },
  chef: {
    tint: '#fbfaf4',
    dress: suit((x, y, part) =>
      side(x) === 2 && part === 'top' && (y === 32 || y === 34) ? line : trousers(part, '#6d7488'),
    ),
    front: [
      (x, y) =>
        (oval(x, y, 7, -5, 5.6) ||
          oval(x, y, 15, -7, 6.4) ||
          oval(x, y, 23, -5, 5.6) ||
          box(x, y, 5, -4, 25, 5)) &&
        (y >= 3 || (y > -2 && x % 5 === 0) ? '#d5d5d2' : '#fbfaf4'),
    ],
  },
  sleuth: {
    tint: '#b78a5a',
    dress: suit((x, y, part) =>
      x === 15 && y < 35 && y > 30
        ? red
        : side(x) <= 1 && y < 33
          ? white
          : y === 35 && part === 'top'
            ? shade('#b78a5a', 0.7)
            : part === 'top' || part === 'arm'
              ? null
              : trousers(part),
    ),
    front: [
      (x, y) =>
        y >= -6 &&
        y <= 5 &&
        side(x) <= 9.5 - (y < -4 ? 1.5 : 0) &&
        !(y < -4 && side(x) < 3) &&
        (y >= 1 ? '#74452a' : '#b78a5a'),
      (x, y) => oval(x, y, 15, 5.5, 18.5, 2.5) && (y > 6 ? shade('#b78a5a', 0.76) : '#b78a5a'),
    ],
  },
  miner: {
    tint: '#7d8a6a',
    dress: suit((x, y, part) =>
      (side(x) === 3 && part === 'top') || y === 36 ? '#ef8d42' : trousers(part, '#7d8a6a'),
    ),
    front: [
      (x, y) => y <= 6 && around(x, y, 2) && (side(x) === 7 ? gold : yellow),
      (x, y) => box(x, y, -2, 5, 32, 7) && gold,
      (x, y) => oval(x, y, 15, 1, 3.6) && (oval(x, y, 15, 1, 2) ? white : '#cfd8ea'),
    ],
  },
  ninja: {
    tint: '#3b4566',
    hair: 'none',
    dress: suit((x, y) => (y === 36 || box(x, y, 17, 37, 17, 39)) && red),
    front: [
      (x, y) => (oval(x, y, 33, 5, 3, 2) || oval(x, y, 32, 9, 2, 3.4)) && red,
      (x, y) => inHead(x, y) && (y <= 9 || y >= 19) && (y >= 7 && y <= 9 ? red : '#3b4566'),
    ],
  },
  pirate: {
    tint: '#2f3550',
    dress: (x, y, part) =>
      part === 'arm' || part === 'top' ? (y === 36 ? '#2f3550' : y % 3 === 1 ? red : white) : trousers(part),
    front: [
      (x, y) =>
        y <= 7 &&
        y >= -8 &&
        side(x) <= 18 &&
        y >= -7.5 + (side(x) / 18) ** 2 * 9 &&
        (y >= 5
          ? yellow
          : oval(x, y, 15, -2.5, 3, 2.4)
            ? y === -2 && side(x) === 1
              ? line
              : white
            : box(x, y, 14, 0, 16, 1)
              ? white
              : '#2f3550'),
    ],
  },
  racer: {
    tint: '#d8574a',
    hair: 'none',
    dress: suit((x) => side(x) <= 1 && white),
    front: [
      (x, y) =>
        around(x, y, 2) &&
        !face(x, y) &&
        (y < 6 && side(x) <= 2 ? white : y > 26 ? shade('#d8574a', 0.76) : '#d8574a'),
    ],
  },
  wizard: {
    tint: '#7a5cc0',
    robe: true,
    dress: suit((x, y) => (y === 36 ? yellow : y > 36 && shade('#7a5cc0', 0.76))),
    front: wizardHat('#7a5cc0'),
  },
  diver: {
    tint: '#e8933a',
    hair: 'none',
    dress: suit((x, y) => (y === 30 ? yellow : y === 36 && shade('#e8933a', 0.7))),
    front: [
      (x, y) => (oval(x, y, -2, 16, 3, 5) || oval(x, y, 32, 16, 3, 5)) && gold,
      (x, y) =>
        around(x, y, 2) &&
        !face(x, y) &&
        (y > 26 || oval(x, y, 15, 16.4, 14, 12) ? gold : (x === 9 || x === 21) && y === 2 ? white : yellow),
    ],
  },
  knight: {
    tint: '#a9b2c3',
    hair: 'none',
    dress: suit((x, y) =>
      (y === 32 && side(x) === 1) ||
      (y === 33 && side(x) <= 2) ||
      (y === 34 && side(x) <= 1) ||
      (y === 35 && x === 15)
        ? red
        : y === 36 && '#6f788a',
    ),
    front: [
      (x, y) => (oval(x, y, 15, -4, 3, 5) || oval(x, y, 19, -5, 4, 3)) && red,
      (x, y) =>
        around(x, y, 2) &&
        !face(x, y) &&
        (y > 26 ? '#7d8698' : y < 5 && x > 5 && x < 11 ? '#d3daea' : '#a9b2c3'),
    ],
  },
  astro: {
    tint: '#eceff6',
    hair: 'none',
    dress: suit((x, y) =>
      box(x, y, 12, 32, 18, 34) ? (x < 14 ? blue : x < 17 ? red : yellow) : y === 36 && '#aeb4c2',
    ),
    front: [
      (x, y) => (oval(x, y, -2, 16, 3, 4) || oval(x, y, 32, 16, 3, 4)) && '#aeb4c2',
      (x, y) => around(x, y, 2.4) && !face(x, y) && (y > 26 ? '#c4c9d6' : '#eceff6'),
    ],
  },
  royal: {
    tint: '#a83a55',
    robe: true,
    back: cape('#a83a55', white),
    dress: suit((x, y) => (y === 30 ? white : y === 36 ? yellow : blue)),
    front: [crown(blue)],
  },
};
/** Hair behind the head, and in front of it. */
type Hair = { back?: Shape; front: Shape };
/** Hair that hangs down, with round ends. */
const locks = (x: number, y: number, end: number) =>
  y > 14 && y <= end && side(x) <= 17 - Math.max(0, y - end + 3) ** 1.4 * 0.7;
const strands = (c: string, x: number, y: number) => (y < 5 && x > 8 && x < 14 && y > 0 ? shade(c, 1.22) : c);
const fringe = (x: number) => 8 + [0, 1, 1, 0, -1][(Math.round(x) + 25) % 5];
const hairArt: Record<HairId, (c: string) => Hair | null> = {
  none: () => null,
  short: (c) => ({
    front: (x, y) => around(x, y, 1.6) && (y < fringe(x) || (side(x) > 12.5 && y < 14)) && strands(c, x, y),
  }),
  spiky: (c) => ({
    front: (x, y) =>
      around(x, y, 1 + (y < 9 ? 5 * Math.abs(((((angle(x, y) * 3.4) % 1) + 1) % 1) - 0.5) * 2 : 0)) &&
      (y < fringe(x) || (side(x) > 12.5 && y < 14)) &&
      strands(c, x, y),
  }),
  bob: (c) => ({
    back: (x, y) => ((y < 26 && around(x, y, 2.4)) || locks(x, y, 27)) && shade(c, 0.76),
    front: (x, y) =>
      ((y < 26 && around(x, y, 2.4)) || locks(x, y, 27)) && (y < 8 || side(x) > 12) && strands(c, x, y),
  }),
  long: (c) => ({
    back: (x, y) => (around(x, y, 2.4) || locks(x, y, 36)) && shade(c, 0.76),
    front: (x, y) =>
      (around(x, y, 2.4) || locks(x, y, 36)) &&
      (y < 4 + Math.abs(x - 11) * 0.45 || side(x) > 12) &&
      strands(c, x, y),
  }),
  curly: (c) => ({
    front: (x, y) =>
      around(x, y, 3 + Math.sin(angle(x, y) * 11) * 1.3) &&
      (y < 7 + Math.sin(x * 1.3) * 1.2 || (side(x) > 12.5 && y < 19)) &&
      ((x * 3 + y * 5) % 13 === 0 ? shade(c, 1.35) : c),
  }),
  buns: (c) => ({
    back: (x, y) =>
      (oval(x, y, 4, -1, 5.4) || oval(x, y, 26, -1, 5.4)) &&
      (oval(x, y, 3, -3, 1.5) || oval(x, y, 25, -3, 1.5) ? shade(c, 1.22) : c),
    front: (x, y) =>
      around(x, y, 1.2) && (y < 4 + side(x) * 0.42 || (side(x) > 13 && y < 13)) && strands(c, x, y),
  }),
};
const hatArt: Record<HatId, (c: string) => Shape[]> = {
  none: () => [],
  cap: (c) => [
    (x, y) => y <= 6 && around(x, y, 1.8) && (x === 15 && y < 5 ? shade(c, 0.76) : c),
    (x, y) => oval(x, y, 21, 6.5, 14, 2.4) && shade(c, 0.76),
  ],
  beanie: (c) => [
    (x, y) => oval(x, y, 15, -4, 3.6) && white,
    (x, y) => y <= 7 && around(x, y, 1.8) && (y >= 4 ? (x % 2 ? white : shade(c, 0.76)) : c),
  ],
  headset: (c) => [
    (x, y) => y < 13 && around(x, y, 3) && !around(x, y, 0) && '#4a4658',
    (x, y) => (oval(x, y, -1.5, 15, 3.4, 5.4) || oval(x, y, 31.5, 15, 3.4, 5.4)) && c,
  ],
  wizard: wizardHat,
  crown: () => [crown('#e0588c')],
  leaf: () => [
    (x, y) =>
      (oval(x, y, 11, -3, 4.6, 2.8) || oval(x, y, 19, -4, 4.6, 2.8) || box(x, y, 14, -3, 16, 1)) &&
      (y >= -2 && side(x) <= 1 ? '#3f8a50' : '#7cc06a'),
  ],
};
const heldArt: Record<HeldId, Shape[]> = {
  none: [],
  mug: [
    (x, y) => oval(x, y, 29.5, 34, 2.6, 2.6) && !oval(x, y, 29.5, 34, 1) && white,
    (x, y) => box(x, y, 23, 31, 29, 37) && (y === 32 ? '#9a6238' : white),
  ],
  lantern: [
    (x, y) => box(x, y, 24, 30, 28, 32) && '#6d7488',
    (x, y) => box(x, y, 23, 32, 29, 39) && (oval(x, y, 26, 36, 1.4, 1.6) ? white : yellow),
  ],
  flower: [
    (x, y) => box(x, y, 25, 30, 27, 37) && '#3f8a50',
    (x, y) =>
      (oval(x, y, 24, 28, 2.6) ||
        oval(x, y, 28, 28, 2.6) ||
        oval(x, y, 26, 26, 2.6) ||
        oval(x, y, 26, 30, 2.6)) &&
      (oval(x, y, 26, 28, 1.2) ? yellow : '#f59ab5'),
  ],
  sword: [
    (x, y) => y >= 20 && y <= 33 && Math.abs(x - (24 + (33 - y) * 0.62)) <= 1.7 && white,
    (x, y) => Math.abs((x - 24) * 0.62 - (y - 33)) <= 1.4 && Math.abs(x - 24) <= 3.4 && yellow,
  ],
};

/** Hats that leave all of the hair in sight. */
const open: readonly HatId[] = ['none', 'headset', 'leaf', 'crown'];

/**
 * Draws one shape over another into a grid, from the back to the front, and gives each its dark
 * outline.
 */
export function paint(look: Look, pose: Pose = 'stand'): Cells {
  const grid: Cells = Array.from({ length: artHeight }, () => Array<string | null>(artWidth).fill(null));
  const set = (x: number, y: number, c: string) => {
    if (grid[y + over]?.[x + left] !== undefined) grid[y + over][x + left] = c;
  };
  const draw = (shape: Shape, hasLine = true) => {
    const cells = grid.map((row, y) => row.map((_, x) => shape(x - left, y - over) || null));
    cells.forEach((row, y) =>
      row.forEach((c, x) => {
        if (!c) return;
        const isEdge = !row[x - 1] || !row[x + 1] || !cells[y - 1]?.[x] || !cells[y + 1]?.[x];
        grid[y][x] = hasLine && isEdge ? line : c;
      }),
    );
  };

  const skin = bodyColors[look.body].color;
  const worn = look.outfit === 'none' ? null : outfits[look.outfit];
  const tint = worn?.tint ?? clothColors[look.color].color;
  const wear = worn ? worn.dress : clothesArt[look.clothes];
  const isCovered = worn ? look.outfit !== 'royal' : !open.includes(look.hat);
  const hair = worn?.hair === 'none' ? null : hairArt[look.hair](hairColors[look.hairColor].color);
  // A hat hides whatever stands up above it.
  const under =
    (shape: Shape): Shape =>
    (x, y) =>
      (!isCovered || y >= 5) && shape(x, y);

  if (hair?.back) draw(under(hair.back));
  if (!worn && look.clothes === 'cape') draw(cape(shade(tint, 0.8)));
  if (worn?.back) draw(worn.back);

  const cloth = (x: number, y: number) => wear?.(x, y, partOf(x, y), tint) ?? skin;
  // An arm that is up is a stub of its own, behind the body.
  const isUp = [pose === 'cheer', pose !== 'stand'];
  const raised =
    (isRight: boolean): Shape =>
    (x, y) => {
      const out = (isRight ? x : 30 - x) - 19;
      const along = Math.max(0, Math.min(1, (out * 9 - (y - 32) * 5) / 106));
      const isArm = (out - 9 * along) ** 2 + (y - 32 + 5 * along) ** 2 <= 7;
      return isArm && (out > 6 ? skin : cloth(isRight ? 22 : 8, 31));
    };
  if (isUp[0]) draw(raised(false));
  if (isUp[1]) draw(raised(true));
  draw(
    (x, y) =>
      (inBody(x, y, [!isUp[0], !isUp[1]]) || (worn?.robe && x === 15 && y > 38 && y <= 41)) && cloth(x, y),
  );
  if (worn?.robe) for (const x of [14, 15, 16]) for (const y of [38, 39, 40]) set(x, y, cloth(x, y));
  else for (const x of [14, 16]) set(x, 38, line);
  // The line between an arm and the body. A raised arm is part of the shoulder.
  [10, 20].forEach((x, index) => {
    if (isUp[index]) for (let y = 30; y <= 33; y++) set(x, y, cloth(index ? 19 : 11, y));
    else for (let y = 32; y <= 35; y++) set(x, y, line);
  });

  draw((x, y) => inHead(x, y) && skin);
  if (hair) draw(under(hair.front));
  for (const shape of worn ? worn.front : hatArt[look.hat](tint)) draw(shape);
  if (look.outfit === 'astro') draw(glint, false);
  for (const x of [9, 21]) {
    if (pose === 'cheer') for (const [dx, y] of happyEye) set(x + dx, y, line);
    else for (let y = 11; y <= 17; y++) set(x, y, line);
  }
  if (look.outfit !== 'ninja') for (const x of [14, 15, 16]) set(x, 23, line);
  if (pose === 'stand') for (const shape of heldArt[look.held]) draw(shape);
  return grid;
}

/** A line around the outside, so the dark one stays visible on a dark page. */
export function withRim(cells: Cells, rim: string): Cells {
  const at = (x: number, y: number) => cells[y]?.[x] ?? null;
  return Array.from({ length: artHeight + 2 }, (_, y) =>
    Array.from(
      { length: artWidth + 2 },
      (_, x) =>
        at(x - 1, y - 1) ??
        (at(x, y - 1) || at(x - 2, y - 1) || at(x - 1, y) || at(x - 1, y - 2) ? rim : null),
    ),
  );
}

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 0.3 + g * 0.59 + b * 0.11) / 255;
};
/** For themes with only a few colors: each one becomes the nearest of theirs, by how light it is. */
export function inInks(cells: Cells, inks: readonly string[], kind: 'few' | 'two'): Cells {
  const sorted = [...inks].sort((a, b) => light(a) - light(b));
  const last = sorted.length - 1;
  return cells.map((row, y) =>
    row.map((c, x) => {
      if (!c) return null;
      const lightness = light(c);
      if (kind === 'few') return sorted[Math.min(last, Math.floor(lightness * sorted.length))];
      if (lightness <= 0.27) return sorted[0];
      // Beside an eye or an edge it stays light, or those would drown in the dots.
      const besideDark = [cells[y][x - 1], cells[y][x + 1]].some((next) => next && light(next) <= 0.27);
      // Every other dot stands for a color in between.
      return lightness > 0.5 || besideDark || (x + y) % 2 === 0 ? sorted[last] : sorted[0];
    }),
  );
}
