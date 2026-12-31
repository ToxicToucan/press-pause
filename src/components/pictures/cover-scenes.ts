/**
 * The pixel scenes on covers without a picture, such as a castle or a race track, and the few shapes they are
 * painted with. `cover-art.ts` turns a scene into something the screen can draw.
 */
import type { Genre } from '@/domain/games/game';

/**
 * The pixel scenes used when a game has no box art. A scene answers one question,
 * which of four shades belongs at x, y: 0 shade, 1 middle, 2 light, 3 silhouette.
 * Colors come from the theme, so the same drawing works in all of them.
 *
 * Every scene is our own idea of a genre. Never base one on a specific game. One
 * theme shows 0 and 3 as the same black, and 1 and 2 as the same white, so give
 * anything important an outline.
 */
export const coverWidth = 56;
export const coverHeight = 75;

export type Shade = 0 | 1 | 2 | 3;
/** Later calls for the same cell win. `dither` mixes two shades, 0 is all `a` and 1 is all `b`. */
export type Pen = {
  put: (shade: Shade) => void;
  dither: (amount: number, a: Shade, b: Shade) => void;
};
export type Scene = (x: number, y: number, pen: Pen) => void;

/** One shade, or a pattern that picks a shade for each cell. */
type Paint = Shade | ((x: number, y: number) => Shade);
type Point = readonly [number, number];
/** Left, top, right and bottom. */
type Box = readonly [number, number, number, number];
type Inside = (x: number, y: number) => boolean;
type Along = (x: number) => number;

const W = coverWidth;
const H = coverHeight;
const { abs, atan2, ceil, cos, floor, hypot, max, min, PI, round, sin } = Math;

// The classic 4 by 4 Bayer matrix.
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Mixes two shades. An amount of 0 is all `a` and 1 is all `b`. */
const mix =
  (amount: number | ((x: number, y: number) => number), a: Shade, b: Shade) =>
  (x: number, y: number): Shade =>
    (typeof amount === 'number' ? amount : amount(x, y)) * 16 > bayer[(y & 3) * 4 + (x & 3)] + 0.5 ? b : a;

/** Fades from one amount at the top to another at the bottom. */
const fade = (top: number, bottom: number, a: Shade = 0, b: Shade = 1) =>
  mix((_, y) => top + ((bottom - top) * y) / H, a, b);

/** Brightest at one point. */
const glow = (cx: number, cy: number, radius: number, strength = 1, a: Shade = 0, b: Shade = 1) =>
  mix((x, y) => strength * (1 - hypot(x - cx, y - cy) / radius), a, b);

const wave =
  (base: number, phase: number, frequency: number, height = 3): Along =>
  (x) =>
    base + sin(x * frequency + phase) * height + sin(x * frequency * 2.3 + phase * 2) * height * 0.6;

/** Like %, but also repeats evenly left of zero. */
const mod = (value: number, size: number) => ((value % size) + size) % size;

/** The same scattered numbers every time, from 0 to 1. */
const scatter = (n: number) => {
  const value = sin(n * 127.1 + 311.7) * 43758.5453;
  return value - floor(value);
};

/** The box around a circle. Only the dots in it have to be looked at. */
const around = (cx: number, cy: number, radius: number, squash: number): Box => [
  cx - radius,
  cy - radius / squash,
  cx + radius,
  cy + radius / squash,
];

class Picture {
  readonly cells: Shade[][];
  /** Banners are painted wider than covers, from `left` up to `right`. A cover runs from 0 to 56. */
  constructor(
    readonly left = 0,
    readonly right = W,
  ) {
    this.cells = Array.from({ length: H }, () => new Array<Shade>(right - left).fill(0));
  }
  get wide() {
    return this.right - this.left > W;
  }
  set(x: number, y: number, shade: Shade) {
    if (x >= this.left && x < this.right && y >= 0 && y < H) this.cells[y][x - this.left] = shade;
  }

  /** Paints every cell that is inside. The box only saves time, by skipping cells that can't be. */
  area(inside: Inside, paint: Paint, [left, top, right, bottom]: Box = [this.left, 0, this.right, H]) {
    const endX = min(this.right, ceil(right) + 1);
    const endY = min(H, ceil(bottom) + 1);
    for (let y = max(0, floor(top)); y < endY; y++) {
      for (let x = max(this.left, floor(left)); x < endX; x++) {
        if (inside(x, y)) this.set(x, y, typeof paint === 'number' ? paint : paint(x, y));
      }
    }
    return this;
  }
  all(paint: Paint) {
    return this.area(() => true, paint);
  }
  /** A filled rectangle. */
  rect(left: number, top: number, width: number, height: number, paint: Paint) {
    return this.area((x, y) => x >= left && x < left + width && y >= top && y < top + height, paint, [
      left,
      top,
      left + width,
      top + height,
    ]);
  }
  /** A filled circle. `squash` above 1 makes it flatter. */
  disc(cx: number, cy: number, radius: number, paint: Paint, squash = 1) {
    return this.area(
      (x, y) => hypot(x - cx, (y - cy) * squash) < radius,
      paint,
      around(cx, cy, radius, squash),
    );
  }
  /** A circle with a hole in it. */
  ring(cx: number, cy: number, outer: number, inner: number, paint: Paint, squash = 1) {
    return this.area(
      (x, y) => {
        const distance = hypot(x - cx, (y - cy) * squash);
        return distance < outer && distance >= inner;
      },
      paint,
      around(cx, cy, outer, squash),
    );
  }
  /** Everything left and right of the cover. */
  sides(paint: Paint) {
    return this.area((x) => x < 0 || x >= W, paint);
  }
  /** From one side to the other. */
  band(top: number, height: number, paint: Paint) {
    return this.rect(this.left, top, this.right - this.left, height, paint);
  }
  below(line: Along, paint: Paint) {
    return this.area((x, y) => y > line(x), paint);
  }
  /**
   * A filled shape with any number of corners. A dot is inside when a line from it to the side crosses the
   * edge an odd number of times.
   */
  shape(points: readonly Point[], paint: Paint) {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    // Where the edges cross the row that is painted now. They are the same for all of its cells.
    let row = NaN;
    let crossings: number[] = [];
    const cross = (y: number) => {
      row = y;
      crossings = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[j];
        if (ay > y + 0.01 !== by > y + 0.01) {
          crossings.push(((bx - ax) * (y + 0.01 - ay)) / (by - ay) + ax + 0.01);
        }
      }
    };
    return this.area(
      (x, y) => {
        if (y !== row) cross(y);
        let inside = false;
        for (const crossing of crossings) if (x < crossing) inside = !inside;
        return inside;
      },
      paint,
      [min(...xs) - 1, min(...ys) - 1, max(...xs), max(...ys)],
    );
  }
  /** A line of some width, with round ends: every dot that is close enough to it. */
  line(ax: number, ay: number, bx: number, by: number, paint: Paint, width = 1) {
    const length = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    return this.area(
      (x, y) => {
        const t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length));
        return hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= width / 2 + 0.05;
      },
      paint,
      [min(ax, bx) - width, min(ay, by) - width, max(ax, bx) + width, max(ay, by) + width],
    );
  }
  /** Rows of digits. A dot leaves the picture as it is. */
  stamp(left: number, top: number, rows: readonly string[], flip = false) {
    rows.forEach((row, dy) => {
      for (let i = 0; i < row.length; i++) {
        const x = left + (flip ? row.length - 1 - i : i);
        const y = top + dy;
        if (row[i] !== '.') this.set(x, y, Number(row[i]) as Shade);
      }
    });
    return this;
  }
  /** Stars spread over the sky. `seed` picks which pattern, and the same one always gives the same stars. */
  stars(count: number, seed: number, bottom: number, shade: Shade = 2) {
    const width = this.right - this.left;
    for (let i = 0; i < (count * width) / W; i++) {
      this.set(this.left + floor(scatter(seed + i + 500) * width), floor(scatter(seed + i) * bottom), shade);
    }
    return this;
  }
}

type Painting = (p: Picture) => void;

/** A fir tree, one row at a time, with branches that step out. */
const pine = (p: Picture, x: number, top: number, height: number, paint: Paint = 3) => {
  for (let i = 0; i < height; i++) {
    const half = ((i % 5) * 0.45 + i * 0.22) * 1.05;
    p.rect(x - half, top + i, half * 2 + 1, 1, paint);
  }
  p.rect(x - 0.5, top + height, 2, 4, paint);
};

/** Pines along both sides of a wide picture. */
const pines = (p: Picture, seed: number, ground: number, tallest: number) => {
  for (let x = p.left; x < p.right; x += 9) {
    const height = tallest * (0.6 + scatter(seed + x) * 0.4);
    if (x < -5 || x > W + 4) pine(p, x + round(scatter(seed - x) * 5), ground - height, height);
  }
};

/** A row of dark buildings along both sides, with a few lit windows. */
const skyline = (p: Picture, seed: number, ground: number, tallest: number) => {
  for (let x = -8 * ceil(-p.left / 8); x < p.right; x += 8) {
    if (x >= 0 && x < W) continue;
    const top = round(ground - tallest * (0.45 + scatter(seed + x) * 0.55));
    p.rect(x, top, 8, ground - top, 3);
    p.area((cx, cy) => cx % 2 === 0 && cy % 3 === 0 && scatter(cx * 3 + cy * 7) > 0.55, 2, [
      x + 1,
      top + 2,
      x + 5,
      ground - 3,
    ]);
  }
};

/** A tree without leaves: a trunk and five branches, all leaning the same way. */
const bareTree = (p: Picture, x: number, ground: number, height: number, lean: number) => {
  const top = ground - height;
  p.line(x, ground, x + lean, top + height * 0.35, 3, 3);
  p.line(x + lean, top + height * 0.4, x + lean * 2.2, top, 3, 1.4);
  p.line(x + lean, top + height * 0.4, x - lean * 1.8, top + height * 0.08, 3, 1.4);
  p.line(x + lean * 0.6, top + height * 0.6, x + lean * 4, top + height * 0.36, 3);
  p.line(x + lean * 2.6, top + height * 0.46, x + lean * 3.4, top + height * 0.2, 3);
  p.line(x - lean * 0.6, top + height * 0.25, x - lean * 3, top + height * 0.24, 3);
};

const adventure = {
  sail(p) {
    p.all(fade(0, 1.15)).disc(38, 37, 12, 2);
    p.band(
      50,
      25,
      mix((_, y) => 0.9 - (y - 50) / 26, 0, 1),
    );
    p.area(
      (x, y) => y > 50 && y % 3 === 0 && abs(x - 38) < 14 - (y - 50) * 0.3 && sin(x * 1.7 + y) > -0.2,
      2,
    );
    p.line(24, 14, 24, 51, 3, 2).line(35, 22, 35, 51, 3);
    p.shape(
      [
        [23, 17],
        [23, 45],
        [6, 45],
        [12, 32],
      ],
      mix(0.15, 2, 1),
    ).shape(
      [
        [26, 19],
        [35, 33],
        [33, 45],
        [26, 45],
      ],
      2,
    );
    p.shape(
      [
        [36, 25],
        [46, 45],
        [36, 45],
      ],
      mix(0.3, 2, 1),
    );
    p.shape(
      [
        [24, 10],
        [34, 13],
        [24, 16],
      ],
      3,
    );
    p.shape(
      [
        [5, 48],
        [50, 47],
        [43, 57],
        [13, 57],
      ],
      3,
    ).rect(12, 51, 30, 1, 1);
    p.area((x, y) => y > 57 && y < 60 && sin(x * 0.9 + y * 2) > 0 && x > 6 && x < 50, 2);
    p.below(wave(69, 1, 0.3, 1.5), 3);
    if (p.wide) {
      for (const [x, size] of [
        [-52, 1],
        [-88, 0.7],
        [98, 0.8],
        [140, 1],
      ] as const) {
        p.shape(
          [
            [x, 50 - 13 * size],
            [x, 49],
            [x - 8 * size, 49],
          ],
          2,
        ).shape(
          [
            [x + 1, 50 - 11 * size],
            [x + 7 * size, 49],
            [x + 1, 49],
          ],
          2,
        );
        p.rect(x - 9 * size, 49, 18 * size, 2, 3);
      }
    }
  },
  bridge(p) {
    p.all(fade(0.1, 1.1)).disc(28, 20, 8, 2);
    p.below((x) => 32 + abs(x - 28) * -0.3 + sin(x * 0.8) * 2, mix(0.45, 0, 1));
    if (p.wide) {
      p.sides(fade(0.1, 1.1));
      p.area(
        (x, y) => (x < 0 || x >= W) && y > 26 - abs(mod(x + 9, 44) - 22) * 0.5 + sin(x * 0.8) * 1.5,
        mix(0.45, 0, 1),
      );
    }
    p.area(
      (x, y) => y > 30 && abs(x - 28) < 13 + sin(y * 0.4) * 1.5,
      mix((_, y) => 1.1 - (y - 30) / 45, 0, 1),
    );
    p.rect(
      26,
      31,
      5,
      44,
      mix((x, y) => (sin(x * 3 + y * 0.2) > 0 ? 0.95 : 0.6), 1, 2),
    );
    p.area((x, y) => y > 39 && x < 13 + sin(y * 0.5) * 2 - (y - 39) * 0.08, 3);
    p.area((x, y) => y > 39 && x > 43 + sin(y * 0.4) * 2 + (y - 39) * 0.08, 3);
    const deck: Along = (x) => 42 + 7 * (1 - ((x - 28) / 17) ** 2);
    p.area((x, y) => x > 10 && x < 46 && y >= deck(x) && y < deck(x) + 2, 3);
    p.area((x, y) => x > 10 && x < 46 && round(y) === round(deck(x) - 8), 3);
    p.area((x, y) => x > 10 && x < 46 && x % 5 === 0 && y > deck(x) - 8 && y < deck(x), 3);
    p.stamp(27, 38, ['.33.', '.33.', '3333', '3333', '.33.', '.33.', '.33.', '.3.3', '.3.3', '.3.3']);
    pine(p, 6, 23, 14);
    pine(p, 50, 20, 17);
    if (p.wide) {
      pines(p, 3, 44, 20);
    }
  },
  ruins(p) {
    p.all(glow(28, 40, 46, 1.3));
    if (p.wide) {
      p.all((x, y) => glow(28, 40, 95, 1.15)(x, y));
    }
    for (let i = 0; i < 6; i++) {
      p.rect(24 - i * 4, 23 + i * 7, 9 + i * 8, 7, mix(0.32 + i * 0.03, 1, 0)).rect(
        24 - i * 4,
        23 + i * 7,
        9 + i * 8,
        1,
        2,
      );
    }
    p.rect(21, 13, 15, 10, 1).rect(19, 11, 19, 2, 2).rect(25, 16, 7, 7, 3);
    p.shape(
      [
        [25, 23],
        [32, 23],
        [37, 66],
        [20, 66],
      ],
      mix(0.5, 0, 2),
    );
    p.area((x, y) => y > 23 && y % 3 === 0 && abs(x - 28) < 4 + (y - 23) * 0.12, 3);
    p.rect(26, 17, 5, 6, 2);
    p.below(wave(65, 2, 0.25), 3);
    for (const [x, y, side] of [
      [0, 14, 1],
      [55, 8, -1],
      [0, 36, 1],
      [55, 34, -1],
    ] as const) {
      for (let i = 0; i < 5; i++) p.line(x, y, x + side * (8 + i * 1.6), y - 7 + i * 6, 3, 2);
    }
    p.rect(0, 0, 3, H, 3).rect(53, 0, 3, H, 3);
    if (p.wide) {
      for (let x = p.left; x < p.right; x += 17) {
        if (x > -12 && x < W + 2) continue;
        const top = 8 + scatter(x) * 16;
        p.rect(x, top, 3, H, 3);
        for (let i = 0; i < 5; i++) {
          p.line(x + 1, top + 2, x + 11 + i, top - 6 + i * 6, 3, 2).line(
            x + 1,
            top + 2,
            x - 9 - i,
            top - 6 + i * 6,
            3,
            2,
          );
        }
      }
    }
  },
} satisfies Record<string, Painting>;

const rpg = {
  castle(p) {
    p.all(fade(0, 1)).disc(40, 19, 10, 2).stars(14, 3, 30);
    p.below(wave(52, 0, 0.12, 4), mix(0.55, 0, 1));
    const tower = (x: number, top: number, width: number, roof: number) => {
      p.rect(x, top, width, 70 - top, 3).shape(
        [
          [x - 2, top],
          [x + width / 2, top - roof],
          [x + width + 2, top],
        ],
        3,
      );
      p.rect(x + width / 2 - 1, top + 5, 2, 3, 2);
    };
    tower(10, 36, 7, 12);
    tower(20, 24, 9, 16);
    tower(33, 32, 8, 13);
    tower(44, 42, 6, 10);
    p.rect(10, 48, 38, 20, 3);
    p.area((x, y) => y > 45 && y < 48 && x > 9 && x < 48 && x % 4 < 2, 3);
    p.disc(29, 57, 4, 2).rect(26, 57, 7, 8, 2).rect(29, 53, 1, 12, 3);
    p.line(24, 8, 24, 2, 3).shape(
      [
        [25, 1],
        [31, 3],
        [25, 5],
      ],
      2,
    );
    p.below((x) => 64 + ((x - 28) / 14) ** 2 * 1.5, 3);
    p.area((x, y) => y > 65 && abs(x - 28 - sin(y * 0.5) * 3) < 2 + (y - 65) * 0.4, mix(0.6, 0, 1));
    if (p.wide) {
      pines(p, 8, 70, 20);
    }
  },
  dragon(p) {
    p.all(fade(0.15, 1.2)).disc(28, 25, 19, 2);
    p.shape(
      [
        [27, 30],
        [18, 13],
        [2, 9],
        [6, 18],
        [3, 26],
        [10, 25],
        [12, 33],
        [18, 30],
        [23, 37],
      ],
      3,
    );
    p.shape(
      [
        [30, 29],
        [36, 11],
        [53, 5],
        [50, 15],
        [55, 23],
        [47, 23],
        [46, 31],
        [39, 29],
        [34, 36],
      ],
      3,
    );
    p.shape(
      [
        [25, 28],
        [31, 27],
        [34, 38],
        [29, 47],
        [24, 38],
      ],
      3,
    );
    p.line(28, 29, 26, 18, 3, 4)
      .shape(
        [
          [24, 20],
          [24, 15],
          [28, 13],
          [36, 17],
          [35, 19],
          [29, 19],
        ],
        3,
      )
      .line(26, 15, 22, 11, 3, 1.4);
    p.line(29, 45, 34, 52, 3, 2)
      .line(34, 52, 42, 52, 3, 2)
      .shape(
        [
          [41, 49],
          [47, 51],
          [42, 55],
        ],
        3,
      );
    p.rect(29, 15, 2, 1, 2);
    p.below((x) => 60 - abs(mod(x + 6, 22) - 11) * 0.9 + sin(x * 1.3), mix(0.4, 0, 1));
    p.below((x) => 69 - abs(mod(x + 14, 26) - 13) * 0.6 + sin(x * 1.7), 3);
    p.stamp(38, 58, ['..3..', '.333.', '33333', '32323', '33333', '33333']);
  },
  sword(p) {
    p.all(glow(28, 30, 46, 0.6));
    if (p.wide) {
      p.all(glow(28, 34, 110, 0.7));
    }
    p.area((x, y) => y < 60 && abs(x - 28) < 7 + (60 - y) * 0.2, glow(28, 34, 60, 1.2));
    p.rect(25, 21, 7, 35, 3).rect(26, 21, 5, 35, 2).rect(28, 21, 1, 35, 1).rect(30, 21, 1, 35, 1);
    p.rect(18, 18, 21, 3, 3)
      .rect(17, 17, 3, 5, 3)
      .rect(37, 17, 3, 5, 3)
      .rect(26, 9, 5, 9, 3)
      .disc(28, 7, 3.4, 3);
    p.rect(28, 7, 1, 1, 2).area((x, y) => x > 25 && x < 31 && y > 9 && y < 18 && y % 3 === 0, 1);
    p.shape(
      [
        [8, 66],
        [15, 54],
        [24, 51],
        [36, 52],
        [45, 58],
        [50, 67],
      ],
      mix(0.35, 0, 1),
    );
    p.shape(
      [
        [15, 54],
        [24, 51],
        [36, 52],
        [30, 56],
      ],
      2,
    )
      .line(28, 56, 23, 62, 3)
      .line(35, 54, 39, 62, 3);
    p.below(wave(66, 1, 0.4, 1), 3);
    for (const x of [3, 9, 14, 43, 48, 53]) p.line(x, 68, x + (x % 2 ? 2 : -2), 61, 3);
    pine(p, 3, 26, 34);
    pine(p, 53, 30, 32);
    if (p.wide) {
      pines(p, 21, 70, 44);
    }
  },
} satisfies Record<string, Painting>;

/** The little traveler in the platform scenes. */
const runner = ['.333.', '33333', '32323', '33333', '33333', '.333.', '.3.3.', '.3.3.', '33.33'];

/** A piece of land that floats in the air, with grass on top. */
const island = (p: Picture, x: number, y: number, width: number) => {
  p.shape(
    [
      [x, y + 2],
      [x + width, y + 2],
      [x + width * 0.62, y + width * 0.55],
      [x + width * 0.4, y + width * 0.7],
    ],
    3,
  );
  p.area((cx, cy) => cx >= x && cx < x + width && cy >= y && cy < y + 3 + (cx % 3 === 0 ? 2 : 0), 2);
  p.area((cx, cy) => cx >= x && cx < x + width && cy === y + 2 && cx % 2 === 0, 1);
};

/** A cloud from three circles with a flat bottom. */
const cloud = (p: Picture, x: number, y: number, size: number, paint: Paint) => {
  p.disc(x, y, size, paint)
    .disc(x + size * 1.2, y - size * 0.5, size * 1.2, paint)
    .disc(x + size * 2.5, y, size, paint);
  p.rect(x - size * 0.6, y, size * 3.7, size, paint);
};

const platformer = {
  islands(p) {
    p.all(fade(0.1, 1));
    cloud(p, 6, 12, 3, 1);
    cloud(p, 38, 60, 4, 1);
    cloud(p, 2, 68, 5, 1);
    island(p, 2, 56, 20);
    island(p, 26, 45, 14);
    island(p, 5, 31, 14);
    island(p, 28, 20, 26);
    p.line(48, 5, 48, 20, 3, 1.5).shape(
      [
        [47, 5],
        [38, 8],
        [47, 12],
      ],
      2,
    );
    p.stamp(8, 46, runner);
    for (const [x, y] of [
      [33, 36],
      [12, 22],
      [34, 11],
    ])
      p.stamp(x - 2, y - 2, ['..2..', '.222.', '22222', '.222.', '..2..']);
    if (p.wide) {
      island(p, -38, 40, 24);
      island(p, -70, 22, 16);
      island(p, -104, 50, 26);
      island(p, 68, 48, 20);
      island(p, 96, 26, 26);
      island(p, 134, 50, 18);
      for (const [x, y] of [
        [-26, 30],
        [-62, 12],
        [77, 38],
        [109, 14],
        [142, 40],
      ]) {
        p.stamp(x - 2, y - 2, ['..2..', '.222.', '22222', '.222.', '..2..']);
      }
    }
  },
  gears(p) {
    p.all(fade(0.3, 0));
    const gear = (cx: number, cy: number, radius: number, teeth: number, turn: number) => {
      p.area((x, y) => {
        const angle = atan2(y - cy, x - cx) + turn;
        return hypot(x - cx, y - cy) < radius + (cos(angle * teeth) > 0 ? 3 : 0);
      }, 1);
      p.ring(cx, cy, radius * 0.72, radius * 0.38, 3);
      for (let i = 0; i < 3; i++) {
        const a = turn + (i * PI) / 3;
        const reach = radius * 0.8;
        p.line(cx - cos(a) * reach, cy - sin(a) * reach, cx + cos(a) * reach, cy + sin(a) * reach, 1, 2.4);
      }
      p.disc(cx, cy, radius * 0.16, 3);
    };
    p.disc(12, 14, 13, mix(0.85, 0, 1));
    gear(42, 15, 12, 8, 0.2);
    gear(10, 41, 12, 8, 0);
    gear(40, 54, 11, 8, 0.4);
    if (p.wide) {
      gear(-24, 18, 14, 9, 0.1);
      gear(-52, 48, 15, 10, 0.3);
      gear(-88, 20, 13, 8, 0);
      gear(-106, 56, 12, 8, 0.2);
      gear(78, 38, 15, 10, 0);
      gear(108, 14, 12, 8, 0.3);
      gear(118, 52, 14, 9, 0.1);
      gear(152, 30, 15, 10, 0.2);
      p.rect(-74, 33, 40, 3, 2).rect(-74, 36, 40, 2, 3).rect(92, 31, 44, 3, 2).rect(92, 34, 44, 2, 3);
    }
    p.rect(0, 22, 24, 3, 2).rect(0, 25, 24, 2, 3).rect(28, 35, 28, 3, 2).rect(28, 38, 28, 2, 3);
    p.band(64, 3, 2).band(67, 8, 3);
    p.stamp(10, 13, runner);
    p.line(44, 26, 44, 35, 3, 2).stamp(41, 22, ['.333.', '32223', '32223', '32223', '.333.']);
  },
  ladders(p) {
    p.all(glow(41, 14, 60, 1));
    if (p.wide) {
      p.all((x, y) => mix(0.62 + sin(x * 0.05) * 0.25 - y / 200, 0, 1)(x, y));
    }
    p.area(
      (x, y) =>
        y < 6 + abs(sin(x * 0.5)) * 6 ||
        (!p.wide && (x < 3 + sin(y * 0.4) * 1.5 || x > 52 + sin(y * 0.5) * 1.5)),
      3,
    );
    for (const [x, y, width] of [
      [3, 62, 50],
      [3, 46, 34],
      [20, 30, 33],
      [3, 20, 12],
    ]) {
      p.rect(x, y, width, 2, 2).rect(x, y + 2, width, 4, 3);
      p.area((cx, cy) => cx >= x && cx < x + width && cy >= y + 6 && cy < y + 6 + scatter(cx) * 4, 3);
    }
    if (p.wide) {
      for (const [x, y, width] of [
        [-46, 38, 40],
        [-60, 62, 60],
        [-110, 26, 46],
        [-114, 50, 40],
        [60, 46, 40],
        [54, 62, 70],
        [88, 22, 40],
        [120, 42, 50],
      ]) {
        p.rect(x, y, width, 2, 2).rect(x, y + 2, width, 4, 3);
        p.area((cx, cy) => cy < y + 6 + scatter(cx) * 4, 3, [x, y + 6, x + width - 1, y + 9]);
      }
      for (const [x, y, height] of [
        [-24, 38, 24],
        [-80, 26, 24],
        [76, 46, 16],
        [94, 22, 24],
      ]) {
        p.rect(x, y - 2, 1, height + 2, 2).rect(x + 5, y - 2, 1, height + 2, 2);
        p.area((_, cy) => cy % 3 === 0, 2, [x + 1, y - 1, x + 3, y + height - 2]);
      }
    }
    for (const [x, y, height] of [
      [30, 46, 16],
      [23, 30, 16],
    ]) {
      p.rect(x, y - 2, 1, height + 2, 2).rect(x + 5, y - 2, 1, height + 2, 2);
      p.area((cx, cy) => cx > x && cx < x + 5 && cy >= y - 1 && cy < y + height && cy % 3 === 0, 2);
    }
    p.stamp(42, 19, ['.222....', '2...2222', '2...2.22', '.222....']);
    p.disc(12, 56, 6, 1).stamp(10, 53, runner);
    p.below(() => 67, 3);
    p.area((x, y) => y >= 57 && y < 62 && x > 39 && x < 51 && abs((x % 4) - 2) < (y - 56) * 0.5, 1);
  },
  hilltops(p) {
    p.all(fade(0, 0.85)).disc(13, 15, 7, 2);
    cloud(p, 26, 13, 2.6, 1);
    p.area(
      (x, y) => hypot(x - 42, (y - 68) * 0.75) < 24,
      (x) => (floor((x + 1) / 4) % 2 ? 1 : 0),
    );
    p.area(
      (x, y) => hypot(x - 12, (y - 74) * 0.8) < 21,
      (_, y) => (floor(y / 4) % 2 ? 1 : 0),
    );
    if (p.wide) {
      for (const [x, top, r, tall] of [
        [-34, 40, 26, 1],
        [-74, 48, 24, 0],
        [-108, 38, 22, 1],
        [92, 46, 24, 0],
        [128, 38, 26, 1],
        [164, 48, 20, 0],
      ]) {
        p.area(
          (cx, cy) => hypot(cx - x, (cy - top - r) * 0.85) < r,
          (cx, cy) => (floor((tall ? cx : cy) / 4) % 2 ? 1 : 0),
        );
      }
      cloud(p, -40, 16, 4, 1);
      cloud(p, -92, 22, 3, 1);
      cloud(p, 86, 18, 4, 1);
      cloud(p, 136, 12, 3, 1);
    }
    p.below(wave(62, 1, 0.12, 1.5), 3).area(
      (x, y) => y > wave(62, 1, 0.12, 1.5)(x) && y < wave(65, 1, 0.12, 1.5)(x),
      2,
    );
    p.shape(
      [
        [8, 38],
        [25, 38],
        [21, 43],
        [13, 43],
      ],
      3,
    ).rect(8, 37, 17, 2, 2);
    p.shape(
      [
        [33, 28],
        [48, 28],
        [44, 33],
        [37, 33],
      ],
      3,
    ).rect(33, 27, 15, 2, 2);
    p.line(41, 10, 41, 27, 3, 2).shape(
      [
        [42, 10],
        [51, 13],
        [42, 17],
      ],
      2,
    );
    p.stamp(26, 52, runner);
  },
} satisfies Record<string, Painting>;

const action = {
  jets(p) {
    p.all(fade(0.05, 1.15)).disc(28, 62, 15, 2);
    p.below(wave(66, 1, 0.2, 2), 3);
    const jet = (x: number, y: number, size: number) => {
      p.area(
        (cx, cy) => cy > y + 9 * size && cy < 68 && abs(cx - x) < size * (0.6 + (cy - y) * 0.02),
        mix((_, cy) => 1 - (cy - y) / 46, 1, 2),
      );
      p.shape(
        [
          [x, y - 9 * size],
          [x + 2 * size, y],
          [x + 10 * size, y + 6 * size],
          [x + 10 * size, y + 8 * size],
          [x + 2 * size, y + 7 * size],
          [x + 5 * size, y + 11 * size],
          [x - 5 * size, y + 11 * size],
          [x - 2 * size, y + 7 * size],
          [x - 10 * size, y + 8 * size],
          [x - 10 * size, y + 6 * size],
          [x - 2 * size, y],
        ].map(([a, b]) => [a + 0.5, b] as Point),
        3,
      );
      p.rect(x, y - 3 * size, 1, 3 * size, 2);
    };
    jet(28, 17, 1.25);
    jet(12, 38, 0.8);
    jet(44, 38, 0.8);
    if (p.wide) {
      jet(-30, 30, 0.6);
      jet(-62, 44, 0.45);
      jet(88, 26, 0.6);
      jet(124, 40, 0.45);
    }
  },
  mech(p) {
    p.all(fade(0.45, 1.25)).disc(28, 24, 20, 2);
    for (let i = 0; i < 9; i++) p.rect(i * 7 - 2, 46 + scatter(i + 4) * 12, 6, 30, mix(0.3, 3, 0));
    if (p.wide) {
      for (let x = p.left; x < p.right; x += 7) {
        if (x < -8 || x > W) p.rect(x, 34 + scatter(x) * 22, 6, 40, mix(0.3, 3, 0));
      }
    }
    p.rect(23, 8, 11, 9, 3).rect(24, 11, 9, 2, 2).line(33, 9, 37, 3, 3);
    p.shape(
      [
        [14, 19],
        [42, 19],
        [38, 37],
        [18, 37],
      ],
      3,
    )
      .rect(25, 23, 7, 7, 1)
      .rect(27, 25, 3, 3, 2);
    p.rect(4, 17, 9, 11, 3).rect(43, 17, 9, 11, 3).rect(5, 19, 7, 1, 1).rect(44, 19, 7, 1, 1);
    p.rect(5, 29, 6, 14, 3)
      .rect(4, 42, 8, 6, 3)
      .rect(45, 29, 6, 11, 3)
      .rect(44, 40, 8, 5, 3)
      .rect(46, 45, 4, 14, 3);
    p.rect(19, 38, 7, 12, 3).rect(31, 38, 7, 12, 3).rect(16, 51, 10, 17, 3).rect(31, 51, 10, 17, 3);
    p.rect(18, 54, 6, 1, 1)
      .rect(33, 54, 6, 1, 1)
      .rect(18, 57, 6, 1, 1)
      .rect(33, 57, 6, 1, 1)
      .rect(13, 66, 13, 4, 3)
      .rect(31, 66, 13, 4, 3);
    p.area((x, y) => y > 37 && y < 66 && x > 26 && x < 31, 1);
    p.below(wave(69, 0, 0.5, 1), 3);
    if (p.wide) {
      p.disc(-46, 24, 4, 3).disc(-46, 24, 2.6, 2).disc(98, 18, 4, 3).disc(98, 18, 2.6, 2);
      p.line(-60, 24, -32, 24, 3, 1.6).line(84, 18, 112, 18, 3, 1.6);
    }
  },
  duel(p) {
    p.all(fade(0.1, 0.9)).disc(28, 38, 20, 2);
    if (p.wide) {
      p.area(
        (x, y) => (x < 0 || x >= W) && y > 48 - abs(mod(x + 20, 70) - 35) * 0.55 + sin(x),
        mix(0.35, 0, 1),
      );
    }
    p.band(59, 16, 3).area((x, y) => y > 60 && (y === 63 || y === 68), 1);
    p.area((x, y) => y > 60 && abs(((x - 28) * 14) / (y - 46)) % 9 < 0.7, 1);
    p.rect(2, 10, 52, 3, 3).rect(5, 17, 46, 2, 3).rect(5, 10, 3, 50, 3).rect(48, 10, 3, 50, 3);
    p.shape(
      [
        [0, 5],
        [6, 8],
        [50, 8],
        [55, 5],
        [55, 9],
        [51, 11],
        [5, 11],
        [0, 9],
      ],
      3,
    );
    for (const side of [-1, 1]) {
      const at = (x: number) => 28 + side * x;
      p.disc(at(11), 34, 3, 3)
        .line(at(12), 38, at(13), 47, 3, 5)
        .line(at(12), 39, at(4), 37, 3, 2.4)
        .line(at(13), 40, at(8), 44, 3, 2.4);
      p.line(at(12), 47, at(6), 52, 3, 3)
        .line(at(6), 52, at(6), 59, 3, 2.6)
        .line(at(14), 47, at(18), 58, 3, 3);
      p.line(at(14), 33, at(18), 36, 3);
    }
    if (p.wide) {
      for (const x of [-22, -58, -94, 78, 114, 150]) {
        p.rect(x, 34, 2, 26, 3)
          .rect(x - 4, 32, 10, 2, 3)
          .rect(x - 3, 36, 8, 9, 3)
          .rect(x - 2, 37, 6, 7, 2);
      }
    }
  },
  blaze(p) {
    p.all(fade(0.55, 1.2)).disc(44, 10, 5, 2);
    p.area((x, y) => y > 46 - abs(sin(x * 0.45)) * 9 - abs(sin(x * 1.1)) * 4, mix(0.6, 1, 2));
    p.area((x, y) => y > 54 - abs(sin(x * 0.5 + 1)) * 8, 2);
    const heights = [30, 42, 24, 48, 36, 52, 28, 40];
    heights.forEach((top, i) => {
      const x = i * 7;
      p.area((cx, cy) => cx >= x && cx < x + 7 && cy > top + abs(((cx * 5 + i * 3) % 7) - 3) * 1.2, 3);
      p.area(
        (cx, cy) =>
          cx > x &&
          cx < x + 6 &&
          cy > top + 6 &&
          cy < 64 &&
          cx % 2 === (x + 1) % 2 &&
          cy % 4 === 0 &&
          scatter(cx * 9 + cy) > 0.55,
        2,
      );
    });
    p.below(wave(66, 3, 0.6, 1.5), 3);
    p.stamp(12, 11, [
      '...333333333333333',
      '..........3.......',
      '3......33333333...',
      '33....333333322...',
      '.3333333333332223.',
      '..333333333333333.',
      '........33333333..',
      '.........3...3....',
      '.......333333333..',
    ]);
    if (p.wide) {
      skyline(p, 60, 70, 40);
    }
  },
  ringside(p) {
    p.all(fade(0.05, 0.5));
    for (const x of p.wide ? [-98, -62, -26, 10, 28, 46, 82, 118, 154] : [10, 28, 46]) {
      p.shape(
        [
          [x - 2, 7],
          [x + 3, 7],
          [x + 14, 52],
          [x - 13, 52],
        ],
        mix((_, y) => 0.95 - y / 75, 0, 1),
      )
        .rect(x - 3, 3, 7, 4, 3)
        .rect(x - 2, 6, 5, 2, 2);
    }
    p.area((x, y) => y > 38 + abs(sin(x * 0.8)) * 3 && y < 56, 3);
    p.shape(
      [
        [8, 50],
        [47, 50],
        [56, 66],
        [0, 66],
      ],
      2,
    )
      .band(66, 9, 3)
      .area((x, y) => y > 67 && mod(x, 8) < 1, 1);
    for (const y of [36, 42, 48])
      p.line(8, y, 47, y, 1)
        .line(8, y, 1, y + 13, 1)
        .line(47, y, 54, y + 13, 1);
    p.rect(7, 33, 3, 19, 3).rect(46, 33, 3, 19, 3).rect(0, 44, 4, 23, 3).rect(52, 44, 4, 23, 3);
    for (const side of [-1, 1]) {
      const at = (x: number) => 28 + side * x;
      p.disc(at(9), 33, 3.4, 3)
        .line(at(9), 38, at(10), 47, 3, 6)
        .line(at(10), 48, at(6), 58, 3, 3)
        .line(at(11), 48, at(14), 58, 3, 3);
      p.line(at(9), 39, at(4), 41, 3, 2.4)
        .disc(at(3), 37 + side * 2, 2.6, 3)
        .line(at(4), 41, at(3), 38, 3, 2);
      p.rect(at(9) - 1, 47, 3, 1, 2);
    }
    if (p.wide) {
      for (let x = p.left; x < p.right; x += 7) {
        if (x > -8 && x < W + 2) continue;
        const y = 50 + scatter(x) * 5;
        p.disc(x, y, 3.2, mix(0.3, 3, 0)).rect(x - 4, y + 3, 9, 20, mix(0.3, 3, 0));
      }
    }
  },
  clash(p) {
    p.all((x, y) => (cos(atan2(y - 37, x - 28) * 12) > 0.1 ? mix(0.75, 0, 1)(x, y) : mix(0.1, 0, 1)(x, y)));
    p.area((x, y) => hypot(x - 28, y - 37) < 17 + cos(atan2(y - 37, x - 28) * 9) * 7, 3);
    p.area((x, y) => hypot(x - 28, y - 37) < 14 + cos(atan2(y - 37, x - 28) * 9) * 6.5, 2);
    const fist = (flip: boolean) => {
      const at = (x: number) => (flip ? 55 - x : x);
      const y = flip ? 4 : 0;
      p.shape(
        [
          [at(-2), 36 + y],
          [at(8), 30 + y],
          [at(8), 44 + y],
          [at(-2), 50 + y],
        ],
        3,
      );
      p.shape(
        [
          [at(6), 25 + y],
          [at(22), 25 + y],
          [at(27), 29 + y],
          [at(27), 44 + y],
          [at(22), 47 + y],
          [at(6), 47 + y],
        ],
        3,
      );
      p.shape(
        [
          [at(8), 27 + y],
          [at(21), 27 + y],
          [at(25), 30 + y],
          [at(25), 43 + y],
          [at(21), 45 + y],
          [at(8), 45 + y],
        ],
        1,
      );
      for (const row of [31, 36, 41]) p.line(at(17), row + y, at(25), row + y, 3);
      p.line(at(10), 38 + y, at(17), 34 + y, 3, 1.4).line(at(6), 27 + y, at(6), 45 + y, 2, 2);
    };
    fist(false);
    fist(true);
  },
  starship(p) {
    p.all(fade(0.05, 0.3)).stars(36, 130, 75, 1).stars(16, 170, 75);
    p.shape(
      [
        [28.5, 44],
        [32, 54],
        [43, 63],
        [43, 67],
        [33, 65],
        [32, 69],
        [25, 69],
        [24, 65],
        [14, 67],
        [14, 63],
        [25, 54],
      ],
      2,
    );
    p.rect(28, 52, 1, 7, 3)
      .rect(14, 57, 1, 7, 2)
      .rect(42, 57, 1, 7, 2)
      .rect(20, 63, 3, 1, 3)
      .rect(34, 63, 3, 1, 3);
    p.area((x, y) => y > 68 && (abs(x - 26) < 1.4 || abs(x - 31) < 1.4), mix(0.7, 1, 2));
    for (const [x, y] of [
      [14, 48],
      [42, 48],
      [14, 37],
      [42, 37],
      [28, 34],
    ])
      p.rect(x, y, 1, 6, 2);
    const foe = (x: number, y: number) =>
      p
        .shape(
          [
            [x - 7, y - 3],
            [x + 8, y - 3],
            [x + 4, y + 2],
            [x + 0.5, y + 7],
            [x - 3, y + 2],
          ],
          1,
        )
        .disc(x, y - 1, 3, 3)
        .rect(x - 1, y - 1, 3, 1, 2);
    foe(12, 12);
    foe(28, 7);
    foe(28, 22);
    p.area((x, y) => hypot(x - 43, y - 17) < 7 + cos(atan2(y - 17, x - 43) * 7) * 3, 3)
      .area((x, y) => hypot(x - 43, y - 17) < 6 + cos(atan2(y - 17, x - 43) * 7) * 2.6, 2)
      .disc(43, 17, 2.5, 1);
    if (p.wide) {
      for (const [x, y] of [
        [-24, 24],
        [-50, 10],
        [-84, 30],
        [82, 16],
        [104, 38],
        [136, 12],
      ])
        foe(x, y);
    }
  },
} satisfies Record<string, Painting>;

const horror = {
  manor(p) {
    p.all(glow(39, 20, p.wide ? 130 : 58, 1.1)).disc(39, 20, 11, 2);
    p.rect(14, 38, 30, 28, 3).shape(
      [
        [10, 39],
        [18, 25],
        [40, 25],
        [48, 39],
      ],
      3,
    );
    p.rect(20, 18, 10, 24, 3)
      .shape(
        [
          [17, 19],
          [25, 4],
          [33, 19],
        ],
        3,
      )
      .rect(38, 20, 4, 10, 3);
    p.rect(24, 22, 3, 5, 2);
    for (const [x, y] of [
      [17, 43],
      [38, 43],
      [17, 54],
      [38, 54],
    ])
      p.rect(x, y, 4, 6, x + y === 81 ? 0 : 2)
        .rect(x + 2, y, 1, 6, 3)
        .rect(x, y + 3, 4, 1, 3);
    p.rect(26, 52, 6, 13, 0).rect(28, 52, 1, 13, 1);
    p.below((x) => 65 + sin(x * 0.7), 3);
    p.shape(
      [
        [25, 66],
        [33, 66],
        [40, 75],
        [18, 75],
      ],
      mix(0.4, 3, 1),
    );
    bareTree(p, 5, 68, 36, 2);
    for (const [x, y] of [
      [8, 13],
      [14, 20],
      [46, 9],
    ])
      p.stamp(x, y, ['3...3', '33.33', '.333.', '..3..']);
    p.area((x, y) => y > 60 && x % 4 === 0 && (x < 20 || x > 38), 3);
    if (p.wide) {
      for (const [x, height, lean] of [
        [-22, 46, -2],
        [-48, 34, 2],
        [-80, 50, 2.4],
        [-106, 36, -2],
        [74, 40, -2],
        [98, 52, 2.2],
        [130, 36, -2.4],
        [158, 48, 2],
      ]) {
        bareTree(p, x, 69, height, lean);
      }
      for (const [x, y] of [
        [-34, 14],
        [84, 18],
        [92, 11],
      ])
        p.stamp(x, y, ['3...3', '33.33', '.333.', '..3..']);
    }
  },
  hallway(p) {
    p.all(3);
    p.area(
      (x, y) => y > 4 && abs(x - 28) > abs(y - 34) * 0.62,
      mix((x) => abs(x - 28) / 75, 0, 1),
    );
    p.shape(
      [
        [23, 42],
        [33, 42],
        [55, 75],
        [0, 75],
      ],
      mix((x, y) => 0.75 - (y - 42) / 60, 0, 1),
    );
    p.area(
      (x, y) => y > 42 && abs(x - 28) < 3 + (y - 42) * 0.32,
      mix((_, y) => 0.75 - (y - 42) / 40, 0, 2),
    );
    for (const [near, far, top, low] of [
      [0, 6, 14, 75],
      [10, 14, 22, 62],
      [17, 19, 28, 52],
    ]) {
      p.shape(
        [
          [near, top],
          [far, top + 3],
          [far, low - 7],
          [near, low],
        ],
        3,
      );
      p.shape(
        [
          [55 - near, top],
          [55 - far, top + 3],
          [55 - far, low - 7],
          [55 - near, low],
        ],
        3,
      );
    }
    if (p.wide) {
      p.sides(mix(0.45, 0, 1));
      p.area((x, y) => (x < 0 || x >= W) && (y < 8 || y > 60), 3).area(
        (x, y) => (x < 0 || x >= W) && y > 60 && y < 62,
        1,
      );
      for (const x of [-36, -76, -112, 66, 104, 142]) {
        p.rect(x, 20, 24, 41, 3)
          .rect(x + 2, 22, 20, 39, mix(0.18, 0, 1))
          .rect(x + 5, 26, 14, 12, 3)
          .rect(x + 5, 42, 14, 14, 3)
          .disc(x + 19.5, 41, 1.4, 2);
      }
    }
    p.rect(22, 24, 13, 19, 3).rect(23, 25, 11, 18, 2);
    p.stamp(26, 29, [
      '.333.',
      '.333.',
      '..3..',
      '33333',
      '33333',
      '3.3.3',
      '3.3.3',
      '3.3.3',
      '.333.',
      '.3.3.',
      '.3.3.',
      '.3.3.',
      '.3.3.',
      '33.33',
    ]);
    p.line(28, 0, 28, 7, 1)
      .shape(
        [
          [25, 10],
          [28, 6],
          [32, 10],
        ],
        1,
      )
      .rect(27, 11, 3, 1, 2);
  },
  graves(p) {
    p.all(fade(0.05, 1.05))
      .disc(17, 20, 11, 2)
      .disc(21, 17, 9, mix(0.25, 0, 1));
    p.below(wave(50, 2, 0.13, 2), mix(0.35, 0, 1));
    const stone = (x: number, y: number, width: number, height: number, paint: Paint) =>
      p
        .disc(x + width / 2 - 0.5, y + width / 2, width / 2 + 0.2, paint)
        .rect(x, y + width / 2, width, height, paint);
    stone(8, 42, 7, 10, 3);
    stone(24, 45, 6, 8, 3);
    p.rect(39, 34, 3, 20, 3).rect(35, 39, 11, 3, 3);
    p.below(wave(58, 0, 0.15, 1.5), mix(0.35, 3, 0));
    stone(15, 50, 13, 18, 1);
    p.rect(19, 57, 5, 1, 3).rect(21, 55, 1, 7, 3).rect(18, 65, 7, 1, 3);
    p.below(wave(67, 1, 0.2, 1), 3);
    p.stamp(37, 58, [
      '.3...3.',
      '..3.3..',
      '3.3.3.3',
      '3.333.3',
      '.33333.',
      '..333..',
      '..333..',
      '..333..',
      '..333..',
    ]);
    bareTree(p, 50, 62, 48, -2.2);
    p.area((x, y) => y > 54 && y < 57 && sin(x * 0.25 + y * 1.5) > 0.2, 1);
    if (p.wide) {
      for (const [x, y, size] of [
        [-20, 52, 9],
        [-44, 48, 7],
        [-66, 54, 10],
        [-96, 49, 8],
        [66, 53, 9],
        [90, 48, 7],
        [112, 54, 10],
        [142, 50, 8],
      ]) {
        stone(x, y, size, 14, 3);
      }
      p.rect(-34, 36, 3, 24, 3).rect(-38, 41, 11, 3, 3).rect(126, 38, 3, 24, 3).rect(122, 43, 11, 3, 3);
      bareTree(p, -82, 66, 48, 2.4);
      bareTree(p, 102, 66, 50, -2);
      p.below(wave(67, 1, 0.2, 1), 3);
    }
  },
  eyes(p) {
    p.all(glow(28, 36, p.wide ? 105 : 40, 0.95));
    for (const [x, width, bend] of [
      [4, 7, 1],
      [15, 4, -1],
      [40, 5, 1],
      [51, 8, -1],
      [27, 3, 0.5],
    ]) {
      p.area(
        (cx, cy) => abs(cx - x - sin(cy * 0.09) * 2 * bend) < width / 2 + max(0, cy - 58) * 0.25,
        x === 27 ? 0 : 3,
        [x - 12, 0, x + 12, H],
      );
      p.line(x, 22, x + bend * 10, 9, 3, 2).line(x, 34, x - bend * 9, 22, 3);
    }
    p.area((x, y) => y < 9 + sin(x * 0.8) * 3 + sin(x * 0.3) * 3, 3).below(wave(64, 1, 0.3, 1.5), 3);
    if (p.wide) {
      for (let x = p.left; x < p.right; x += 13) {
        if (x > -8 && x < W + 4) continue;
        const width = 3 + scatter(x) * 5;
        p.area((cx, cy) => abs(cx - x - sin(cy * 0.09 + x) * 2) < width / 2 + max(0, cy - 56) * 0.25, 3, [
          x - 12,
          0,
          x + 12,
          H,
        ]);
        p.line(x, 26, x + 9, 13, 3, 2).line(x, 36, x - 8, 25, 3);
      }
    }
    const pair = (x: number, y: number, size: number) => {
      for (const side of [-1, 1]) {
        p.area(
          (cx, cy) =>
            hypot((cx - x - side * size * 1.6) * 0.75, cy - y) < size &&
            cy - y > -size * 0.5 + (cx - x) * -side * 0.35 + size * 0.35,
          2,
          around(x, y, size * 3, 3),
        );
        p.rect(x + side * size * 1.6, y, 1, size, 3);
      }
    };
    p.disc(28, 43, 14, 3, 0.75)
      .shape(
        [
          [18, 34],
          [16, 24],
          [24, 31],
        ],
        3,
      )
      .shape(
        [
          [38, 34],
          [40, 24],
          [32, 31],
        ],
        3,
      );
    pair(28, 38, 4);
    pair(10, 53, 1.8);
    pair(46, 50, 1.8);
    pair(47, 26, 1.6);
    p.area((x, y) => y > 48 && y < 52 && abs(x - 28) < 8 && (x + y) % 3 === 0, 2);
    if (p.wide) {
      for (const [x, y] of [
        [-26, 40],
        [-58, 28],
        [-86, 50],
        [80, 34],
        [112, 48],
        [140, 26],
      ])
        pair(x, y, 1.7);
    }
  },
} satisfies Record<string, Painting>;

const mystery = {
  alley(p) {
    p.all(3).shape(
      [
        [17, 0],
        [39, 0],
        [36, 48],
        [20, 48],
      ],
      fade(0.7, 1.4),
    );
    p.shape(
      [
        [20, 48],
        [36, 48],
        [56, 75],
        [0, 75],
      ],
      mix((x, y) => 0.7 - abs(x - 28) / 40, 3, 1),
    );
    p.area(
      (x, y) => y > 14 && y < 70 && abs(x - 40) < 2 + (y - 14) * 0.24,
      mix((_, y) => 0.75 - (y - 14) / 90, 0, 1),
    );
    for (const [x, y] of [
      [4, 12],
      [10, 12],
      [4, 26],
      [50, 5],
      [10, 40],
    ])
      p.rect(x, y, 4, 7, x === 10 && y === 12 ? 2 : 0);
    p.rect(40, 14, 2, 54, 3)
      .rect(36, 13, 10, 2, 3)
      .shape(
        [
          [37, 13],
          [41, 8],
          [46, 13],
        ],
        3,
      )
      .rect(38, 15, 6, 4, 2);
    p.disc(41, 69, 13, mix(0.55, 1, 2), 3.2);
    p.stamp(20, 40, [
      '...33333...',
      '...33333...',
      '.333333333.',
      '....333....',
      '....333....',
      '..3333333..',
      '.333333333.',
      '.333333333.',
      '.333333333.',
      '.33.333.33.',
      '.33.333.33.',
      '.33.333.33.',
      '..333333...',
      '..333333...',
      '.33333333..',
      '.33333333..',
      '.33333333..',
      '...33.33...',
      '...33.33...',
      '...33.33...',
      '...33.33...',
      '...33.33...',
      '...33.33...',
      '..333.333..',
    ]);
    p.area((x, y) => y > 63 && abs(x - 25 + (y - 63) * 1.2) < 3, 3);
    if (p.wide) {
      p.sides((x, y) => (floor(x / 26) % 2 ? mix(0.22, 3, 0)(x, y) : 3));
      p.area(
        (x, y) =>
          (x < -6 || x > W + 5) &&
          y > 6 &&
          y < 52 &&
          mod(x, 9) > 3 &&
          mod(x, 9) < 8 &&
          y % 13 > 4 &&
          scatter(floor(x / 9) * 5 + floor(y / 13)) > 0.45,
        (x, y) => (scatter(floor(x / 9) * 3 + floor(y / 13) * 11) > 0.6 ? 2 : 0),
      );
      p.area(
        (x, y) => (x < 0 || x >= W) && y > 62,
        mix((x, y) => 0.5 - abs(x - 28) / 300 - (y - 62) / 60, 3, 1),
      );
      for (const x of [-38, -92, 98, 150]) {
        p.rect(x, 22, 2, 44, 3)
          .rect(x - 3, 21, 8, 2, 3)
          .rect(x - 2, 23, 6, 4, 2)
          .disc(x + 1, 67, 11, mix(0.55, 1, 2), 3.4);
      }
    }
  },
  train(p) {
    p.all(fade(0, 1)).disc(14, 15, 7, 2).stars(16, 80, 30);
    p.below((x) => 40 - abs(mod(x + 4, 30) - 15) * 0.8 + sin(x), mix(0.35, 0, 1));
    p.below(wave(46, 1, 0.2, 1.5), 3);
    p.band(53, 2, 1);
    p.shape(
      [
        [0, 34],
        [44, 34],
        [50, 40],
        [53, 47],
        [53, 52],
        [0, 52],
      ],
      3,
    ).rect(0, 33, 43, 1, 1);
    for (const x of [2, 11, 20, 29]) p.rect(x, 38, 6, 6, 2);
    p.stamp(22, 40, ['.33.', '.33.', '3333', '3333']).shape(
      [
        [40, 38],
        [44, 38],
        [48, 43],
        [40, 43],
      ],
      2,
    );
    p.shape(
      [
        [53, 47],
        [55, 44],
        [55, 53],
      ],
      2,
    ).rect(0, 47, 50, 1, 1);
    p.area((x, y) => y > 54 && x % 12 < 3, 3).band(
      55,
      20,
      mix((_, y) => 0.6 - (y - 55) / 34, 0, 1),
    );
    for (const x of [6, 26, 46]) {
      p.rect(x, 55, 5, 20, 3).area(
        (cx, cy) => cy < 62 && cy > 54 && abs(cx - x - 2) < 10 - (cy - 55) * 1.4,
        3,
      );
    }
    p.below(wave(72, 0, 0.4, 1), 3);
    if (p.wide) {
      p.rect(p.left, 34, -p.left, 18, 3).rect(p.left, 33, -p.left, 1, 1).rect(p.left, 47, -p.left, 1, 1);
      for (let x = -9; x > p.left - 9; x -= 9) if (mod(x, 63) > 9) p.rect(x + 2, 38, 6, 6, 2);
      for (let x = -14; x > p.left; x -= 63) p.rect(x, 34, 1, 18, 1);
      for (let x = 6 - 20 * 7; x < p.right; x += 20) {
        p.rect(x, 55, 5, 20, 3).area((cx, cy) => cy > 54 && abs(cx - x - 2) < 10 - (cy - 55) * 1.4, 3, [
          x - 9,
          55,
          x + 12,
          61,
        ]);
      }
      p.below(wave(72, 0, 0.4, 1), 3);
    }
  },
  keyhole(p) {
    p.all(mix((x) => (mod(x, 14) < 1 ? 0 : 0.28), 3, 0));
    p.rect(8, 9, 40, 58, 1).rect(10, 11, 36, 54, mix(0.4, 0, 1));
    for (const [x, y] of [
      [13, 14],
      [42, 14],
      [13, 61],
      [42, 61],
    ])
      p.disc(x, y, 1.8, 2);
    const hole: Inside = (x, y) =>
      hypot(x - 28, y - 29) < 11 || (y >= 29 && y < 59 && abs(x - 28) < 4.5 + (y - 29) * 0.16);
    p.area((x, y) => hole(x - 1, y) || hole(x + 1, y) || hole(x, y - 2) || hole(x, y + 2), 3);
    p.area(
      hole,
      mix((_, y) => 0.5 + (y - 18) / 50, 1, 2),
    );
    p.area((x, y) => hole(x, y) && y > 53, 3);
    p.area((x, y) => hole(x, y) && x > 21 && x < 36 && y > 20 && y < 25 && x % 7 !== 0, 3);
    p.stamp(24, 34, [
      '..333..',
      '..333..',
      '..333..',
      '...3...',
      '.33333.',
      '3333333',
      '3333333',
      '3.333.3',
      '3.333.3',
      '..333..',
      '..333..',
      '..3.3..',
      '..3.3..',
      '..3.3..',
      '..3.3..',
      '..3.3..',
      '..3.3..',
      '..3.3..',
      '.33.33.',
    ]);
    if (p.wide) {
      for (const x of [-44, -96, 66, 118]) {
        p.rect(x, 7, 38, 62, 3).rect(x + 2, 9, 34, 58, 0);
        for (let row = 0; row < 4; row++) {
          for (let i = 0; i < 11; i++) {
            const tall = 7 + floor(scatter(x + row * 13 + i) * 5);
            p.rect(x + 3 + i * 3, 22 + row * 14 - tall, 2, tall, scatter(x * 3 + row + i * 7) > 0.8 ? 2 : 1);
          }
          p.rect(x + 2, 22 + row * 14, 34, 2, 3);
        }
      }
    }
  },
} satisfies Record<string, Painting>;

const scifi = {
  rings(p) {
    p.all(glow(28, 31, p.wide ? 100 : 40, 0.35)).stars(34, 7, 62);
    const tilt = (x: number, y: number) =>
      hypot((x - 28) * 0.92 + (y - 31) * 0.4, ((y - 31) * 0.92 - (x - 28) * 0.4) * 3.6);
    const rings: Paint = (x, y) => (floor(tilt(x, y)) % 5 === 0 ? 3 : 2);
    p.area((x, y) => tilt(x, y) < 30 && tilt(x, y) > 20, rings);
    p.disc(28, 31, 16, 3).disc(
      28,
      31,
      15,
      mix((x, y) => 1.35 - hypot(x - 21, y - 24) / 20, 0, 1),
    );
    p.area(
      (x, y) => hypot(x - 28, y - 31) < 15 && floor((y - x * 0.4 + 40) / 4) % 3 === 0 && x + y < 70,
      mix(0.5, 1, 2),
    );
    p.area((x, y) => tilt(x, y) < 30 && tilt(x, y) > 20 && (y - 31) * 0.92 - (x - 28) * 0.4 > 0, rings);
    p.disc(47, 61, 4, 1).disc(49, 60, 3.5, 0);
    p.below((x) => (p.wide ? wave(68, 1, 0.09, 1.5)(x) : 68 + ((x - 20) / 18) ** 2 * 1.4 + sin(x * 0.9)), 3);
    p.stamp(12, 60, ['..3......', '..3...33.', '.333..33.', '3333333..', '333333333']);
    if (p.wide) {
      p.disc(-52, 22, 7, 1)
        .disc(-55, 19, 7, 0)
        .disc(108, 44, 5, mix(0.6, 1, 2))
        .disc(136, 16, 3, 1);
    }
  },
  launch(p) {
    p.all(fade(0, 0.95)).stars(18, 21, 40).disc(46, 12, 5, 1);
    p.area((x, y) => y > 44 && abs(x - 28) < 3 + sin(y * 0.9) * 1 + (y - 44) * 0.18, 2);
    p.shape(
      [
        [28.5, 5],
        [34, 16],
        [34, 40],
        [23, 40],
        [23, 16],
      ],
      2,
    )
      .rect(31, 14, 3, 26, 1)
      .disc(28, 20, 2.6, 3)
      .rect(23, 30, 11, 2, 3);
    p.shape(
      [
        [23, 30],
        [16, 43],
        [23, 41],
      ],
      3,
    )
      .shape(
        [
          [34, 30],
          [41, 43],
          [34, 41],
        ],
        3,
      )
      .rect(26, 40, 5, 4, 3);
    p.rect(8, 28, 4, 40, 3)
      .area((x, y) => x > 5 && x < 15 && y > 28 && y < 68 && (x + y) % 6 === 0, 3)
      .rect(8, 33, 12, 1, 3);
    for (const [x, y, r] of [
      [6, 66, 7],
      [16, 64, 6],
      [24, 66, 6],
      [34, 66, 6],
      [42, 64, 7],
      [52, 67, 7],
    ])
      p.disc(
        x,
        y,
        r,
        mix((_, cy) => 1 - (cy - y + r) / (r * 1.9), 1, 2),
      );
    if (p.wide) {
      for (let x = p.left; x < p.right; x += 9) {
        const r = 7 - min(4, abs(x - 28) / 26);
        if (x < 0 || x > W)
          p.disc(
            x,
            68,
            r,
            mix((_, cy) => 1 - (cy - 68 + r) / (r * 1.9), 1, 2),
          );
      }
      for (const x of [-46, 92])
        p.rect(x, 36, 3, 32, 3)
          .line(x + 1, 36, x + 1, 26, 3)
          .rect(x - 5, 58, 13, 12, 3)
          .disc(x + 1, 42, 5, 3, 2);
    }
    p.below(() => 70, 3);
  },
  domes(p) {
    p.all(fade(0.1, 1.05))
      .disc(16, 17, 10, 2)
      .disc(13, 14, 2, 1)
      .disc(19, 21, 2.4, 1)
      .disc(38, 29, 4, 1)
      .stars(12, 60, 28);
    p.below((x) => 48 - abs(mod(x + 9, 24) - 12) * 0.7, mix(0.3, 0, 1));
    const dome = (cx: number, base: number, r: number) => {
      const box = around(cx, base, r + 1, 1);
      p.area((x, y) => y <= base && hypot(x - cx, y - base) < r + 1, 3, box);
      p.area(
        (x, y) => y <= base && hypot(x - cx, y - base) < r,
        mix((x, y) => 0.35 + (y - base + r) / (r * 1.6), 1, 2),
        box,
      );
      p.area(
        (x, y) =>
          y <= base &&
          hypot(x - cx, y - base) < r &&
          (x === cx || y === round(base - r * 0.45) || round(hypot((x - cx) * 2, y - base)) === r),
        3,
        box,
      );
    };
    dome(38, 58, 12);
    dome(13, 61, 9);
    p.rect(20, 56, 8, 5, 3).rect(48, 40, 1, 18, 3).disc(48, 39, 3, 3, 1.6);
    p.below(wave(60, 1, 0.3, 1), 3);
    p.disc(14, 69, 5, mix(0.35, 3, 1), 2.5).disc(42, 68, 6, mix(0.35, 3, 1), 2.8);
    if (p.wide) {
      dome(-28, 62, 13);
      dome(-62, 60, 8);
      dome(-94, 63, 11);
      dome(78, 62, 9);
      dome(108, 60, 14);
      dome(146, 62, 9);
      p.below(wave(62, 1, 0.3, 1), 3);
    }
  },
  spacewalk(p) {
    p.all(fade(0.45, 0)).stars(44, 90, 75);
    p.disc(
      62,
      82,
      40,
      mix((x, y) => 1.05 - (hypot(x - 62, y - 82) < 38 ? 0.35 : 0) - (x - 30) / 90, 0, 1),
    );
    p.area((x, y) => hypot(x - 62, y - 82) < 40 && hypot(x - 62, y - 82) > 38, 2);
    p.area((x, y) => hypot(x - 62, y - 82) < 37 && sin(x * 0.3 + y * 0.5) + sin(x * 0.17 - y * 0.2) > 0.9, 2);
    p.area((x, y) => x < 20 && round(y) === round(12 + sin(x * 0.35) * 5 + x * 0.7), 2);
    p.rect(13, 23, 9, 14, 1)
      .disc(25, 20, 8, 3)
      .disc(25, 20, 7, 2)
      .disc(26, 20, 5, 3, 1.2)
      .rect(27, 18, 2, 1, 2);
    p.shape(
      [
        [18, 26],
        [32, 26],
        [33, 41],
        [19, 41],
      ],
      2,
    )
      .rect(23, 31, 5, 4, 3)
      .rect(24, 32, 1, 1, 2)
      .rect(26, 32, 1, 1, 1);
    p.line(32, 29, 42, 24, 2, 4).disc(44, 23, 2.4, 1).line(19, 30, 12, 39, 2, 4).disc(11, 41, 2.4, 1);
    p.line(22, 41, 18, 53, 2, 5)
      .line(30, 41, 34, 51, 2, 5)
      .line(16, 54, 20, 55, 1, 4)
      .line(34, 53, 38, 52, 1, 4);
  },
} satisfies Record<string, Painting>;

const car = [
  '....111111111....',
  '...13333333331...',
  '..1133333333311..',
  '.111111111111111.',
  '11111111111111111',
  '12221111111112221',
  '12221111111112221',
  '11111133333111111',
  '33333333333333333',
  '.333.........333.',
  '.333.........333.',
];

const racing = {
  sundown(p) {
    p.all(fade(0.1, 1.2)).disc(28, 34, 16, 2);
    p.area((x, y) => hypot(x - 28, y - 34) < 16 && y > 30 && (y - 30) % 4 === 0, 1);
    p.below((x) => 42 - abs(mod(x + 11, 22) - 11) * 0.7, 3).band(45, 30, mix(0.35, 0, 1));
    p.shape(
      [
        [26, 45],
        [31, 45],
        [58, 75],
        [-2, 75],
      ],
      3,
    );
    p.area(
      (x, y) => y > 46 && y < 57 && abs(x - 28) < 0.4 + (y - 45) * 0.06 && floor(60 / (y - 42)) % 2 === 0,
      2,
    );
    p.area((x, y) => y > 46 && abs(abs(x - 28) - 1.5 - (y - 45) * 0.88) < 0.4 + (y - 45) * 0.04, 2);
    p.stamp(20, 58, car);
    for (const [x, y] of [
      [7, 46],
      [49, 46],
      ...(p.wide
        ? [
            [-26, 48],
            [-58, 47],
            [-90, 50],
            [84, 48],
            [118, 47],
            [150, 50],
          ]
        : []),
    ]) {
      p.line(x, y, x + (x < 28 ? 1 : -1), 24, 3, 1.6);
      for (const a of [0.2, 0.9, 2.2, 2.9, -0.5, -2.6])
        p.line(x, 24, x + cos(a) * 8, 24 + sin(a) * 6, 3, 1.5);
    }
  },
  nightdrive(p) {
    p.all(fade(0.2, 0.9)).stars(8, 14, 16);
    [
      [0, 18, 9],
      [9, 30, 7],
      [16, 24, 6],
      [34, 27, 7],
      [41, 14, 8],
      [49, 23, 7],
    ].forEach(([x, top, width]) => {
      p.rect(x, top, width, 40, 3);
      p.area(
        (cx, cy) =>
          cx > x &&
          cx < x + width - 1 &&
          cy > top + 1 &&
          cy < 46 &&
          (cx - x) % 2 === 1 &&
          cy % 3 === 0 &&
          scatter(cx * 3 + cy * 7) > 0.35,
        2,
      );
    });
    p.band(47, 28, 3).area((x, y) => y > 47 && abs(x - 28) < 4 + (y - 47) * 0.9, mix(0.22, 3, 0));
    p.area((x, y) => y > 47 && abs(abs(x - 28) - 4 - (y - 47) * 0.9) < 0.8, 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y = 47 + i * i * 4 + i * 2;
        const x = 28 + side * (7 + (y - 47) * 1.1);
        p.line(x, y, x, y - 12 - i * 8, 1)
          .line(x, y - 12 - i * 8, x - side * (3 + i), y - 13 - i * 8, 1)
          .rect(x - side * (3 + i) - 1, y - 12 - i * 8, 3, 1, 2);
      }
    }
    p.area((x, y) => y > 49 && y < 58 && abs(x - 28) < 0.8 && y % 4 < 2, 2).stamp(20, 58, car);
    if (p.wide) {
      skyline(p, 31, 47, 34);
    }
  },
  hairpin(p) {
    p.all(fade(0, 0.75)).disc(42, 11, 5, 2);
    p.below((x) => 16 + abs(x - 20) * 0.75 + sin(x * 1.2), mix(0.5, 0, 1));
    p.shape(
      [
        [20, 16],
        [14, 23],
        [19, 22],
        [22, 25],
        [26, 22],
      ],
      2,
    );
    const road: Point[] = [
      [20, 29],
      [40, 35],
      [44, 39],
      [36, 43],
      [14, 48],
      [9, 53],
      [18, 57],
      [42, 62],
      [50, 68],
      [40, 75],
    ];
    for (const [paint, extra] of [
      [3, 3],
      [2, 1.6],
      [3, 0],
    ] as const) {
      road
        .slice(1)
        .forEach(([x, y], i) => p.line(road[i][0], road[i][1], x, y, paint, 1.5 + i * 0.75 + extra));
    }
    road
      .slice(3)
      .forEach(([x, y], i) =>
        p.line(
          (road[i + 2][0] * 2 + x) / 3,
          (road[i + 2][1] * 2 + y) / 3,
          (road[i + 2][0] + x * 2) / 3,
          (road[i + 2][1] + y * 2) / 3,
          2,
        ),
      );
    p.stamp(22, 52, ['..3333...', '.322223..', '222222222', '222222222', '.33...33.']).stamp(33, 36, [
      '.222.',
      '22222',
      '.3.3.',
    ]);
    pine(p, 4, 32, 12);
    pine(p, 51, 42, 14);
    pine(p, 5, 58, 14);
    pine(p, 28, 64, 12);
    if (p.wide) {
      pines(p, 40, 62, 18);
      pines(p, 77, 76, 20);
    }
  },
  gridstart(p) {
    p.all(fade(0.15, 0.85));
    p.shape(
      [
        [0, 10],
        [18, 22],
        [18, 41],
        [0, 45],
      ],
      3,
    ).shape(
      [
        [55, 10],
        [38, 22],
        [38, 41],
        [55, 45],
      ],
      3,
    );
    p.area(
      (x, y) => (x < 17 || x > 39) && y > 14 + min(x, 55 - x) * 0.6 && y < 40 && (x + y * 3) % 5 === 0,
      mix(0.5, 1, 2),
    );
    p.rect(4, 12, 2, 34, 3).rect(50, 12, 2, 34, 3).rect(4, 9, 48, 11, 3);
    p.area((x, y) => x > 4 && x < 51 && y > 9 && y < 19 && (floor(x / 3) + floor((y - 1) / 3)) % 2 === 0, 2);
    p.shape(
      [
        [18, 42],
        [38, 42],
        [60, 75],
        [-4, 75],
      ],
      3,
    );
    p.area(
      (x, y) =>
        y > 43 && y < 48 && abs(x - 28) < 10 + (y - 42) * 0.7 && (floor(x / 2) + floor(y / 2)) % 2 === 0,
      2,
    );
    p.stamp(18, 52, [
      '.........22.........',
      '........1221........',
      '333...11122111...333',
      '3333..11133111..3333',
      '33331111133111113333',
      '3333..11133111..3333',
      '333...11133111...333',
      '.......111111.......',
      '3333..11111111..3333',
      '33331111111111113333',
      '33331111133111113333',
      '3333.1111331111.3333',
      '3333..11111111..3333',
      '...22222222222222...',
      '...21111111111112...',
      '...22222222222222...',
    ]);
    if (p.wide) {
      const track = (x: number, y: number) => y > 42 && abs(x - 28) < 10 + (y - 42) * 0.67;
      p.area(
        (x, y) => (x < 0 || x >= W) && !track(x, y),
        (x, y) =>
          y < 16
            ? fade(0.15, 0.85)(x, y)
            : y < 44
              ? scatter(x * 5 + y * 11) > 0.72
                ? 2
                : (y + 60) % 7 === 0
                  ? 1
                  : 3
              : y < 49
                ? floor(x / 6) % 2
                  ? 2
                  : 3
                : mix(0.45, 0, 1)(x, y),
      );
      for (let x = p.left; x < p.right; x += 24)
        if (x < -8 || x > W + 4)
          p.rect(x, 5, 1, 12, 3).shape(
            [
              [x + 1, 5],
              [x + 9, 7],
              [x + 1, 10],
            ],
            2,
          );
    }
  },
} satisfies Record<string, Painting>;

const sports = {
  stadium(p) {
    p.all(fade(0, 0.7));
    for (const side of [-1, 1]) {
      const x = 28 + side * 21;
      p.shape(
        [
          [x - 4, 13],
          [x + 4, 13],
          [28 - side * 6, 56],
          [28 + side * 16, 56],
        ],
        mix((_, y) => 0.85 - y / 80, 0, 1),
      );
      p.rect(x, 14, 2, 30, 3).rect(x - 5, 5, 11, 9, 3);
      p.area(
        (cx, cy) => cx > x - 5 && cx < x + 5 && cy > 5 && cy < 13 && (cx - x + 9) % 3 !== 0 && cy % 3 !== 0,
        2,
      );
    }
    p.area(
      (x, y) => y > 37 - ((x - 28) / 28) ** 2 * -4 && y < 51,
      mix((x, y) => 0.3 + scatter(x * 5 + y * 9) * 0.3, 3, 1),
    );
    p.band(50, 1, 2).band(51, 24, (x, y) => (floor(((x - 28) * 12) / (y - 34) + 40) % 2 ? 1 : 0));
    p.rect(17, 42, 1, 13, 2)
      .rect(38, 42, 1, 13, 2)
      .rect(17, 42, 22, 1, 2)
      .area((x, y) => x > 17 && x < 38 && y > 42 && y < 55 && (x + y) % 3 === 0, 1);
    p.rect(8, 55, 40, 1, 2).line(8, 55, 0, 64, 2).line(48, 55, 55, 64, 2);
    p.disc(28, 67, 5.6, 3)
      .disc(28, 67, 4.8, 2)
      .stamp(26, 65, ['..3..', '.333.', '.333.', '3...3'])
      .rect(24, 66, 1, 2, 3)
      .rect(32, 66, 1, 2, 3);
    if (p.wide) {
      for (const x of [-46, -92, 100, 146]) {
        p.rect(x, 14, 2, 30, 3).rect(x - 5, 5, 11, 9, 3);
        p.area((cx, cy) => mod(cx - x + 9, 3) !== 0 && cy % 3 !== 0, 2, [x - 4, 6, x + 3, 11]);
      }
    }
  },
  hoop(p) {
    p.all(fade(0.05, 1.1));
    [
      [0, 48, 8],
      [8, 56, 6],
      [14, 44, 7],
      [21, 53, 8],
      [29, 58, 6],
      [47, 50, 9],
    ].forEach(([x, top, width]) => p.rect(x, top, width, 25, mix(0.2, 3, 0)));
    p.rect(46, 14, 3, 56, 3).line(46, 27, 38, 27, 3, 2);
    p.shape(
      [
        [27, 9],
        [49, 6],
        [49, 29],
        [27, 28],
      ],
      3,
    )
      .shape(
        [
          [28, 10],
          [48, 8],
          [48, 27],
          [28, 27],
        ],
        2,
      )
      .ring(38, 21, 4.6, 3.4, 3);
    p.rect(20, 29, 16, 2, 3);
    p.area(
      (x, y) =>
        y > 30 &&
        y < 42 &&
        abs(x - 28) < 7.5 - (y - 30) * 0.28 &&
        ((x + y) % 4 === 0 || (x - y + 80) % 4 === 0),
      2,
    );
    p.disc(17, 15, 7, 3).disc(17, 15, 6, 2).line(11, 15, 23, 15, 3).line(17, 9, 17, 21, 3);
    p.area(
      (x, y) =>
        hypot(x - 17, y - 15) < 6 &&
        (round(hypot(x - 8, y - 15)) === 6 || round(hypot(x - 26, y - 15)) === 6),
      3,
    );
    p.area(
      (x, y) => x < 11 && y > 20 && y < 46 && round(hypot(x - 22, (y - 46) * 0.8)) === 21 && y % 3 !== 0,
      2,
    );
    p.below(() => 68, 3).area((x, y) => y === 71 && x % 9 < 6, 1);
    if (p.wide) {
      skyline(p, 12, 68, 28);
    }
  },
  halfpipe(p) {
    p.all(fade(0.15, 1.1)).disc(36, 25, 13, 2);
    p.below((x) => 52 + scatter(floor(x / 6)) * 7 - 5, mix(0.35, 0, 1));
    const ramp: Along = (x) => 68 - max(0, (abs(x - 28) - 8) / 20) ** 2.4 * 24;
    p.below(ramp, 3).area((x, y) => y > ramp(x) && y < ramp(x) + 2, 2);
    p.area((x, y) => y > ramp(x) + 4 && x % 6 === 0, 1);
    p.line(2, 44, 2, 32, 3).line(54, 44, 54, 32, 3).line(0, 33, 4, 33, 3).line(52, 33, 55, 33, 3);
    p.disc(23, 17, 3.2, 3).line(23, 20, 26, 29, 3, 4).line(25, 23, 16, 20, 3, 2).line(25, 23, 34, 18, 3, 2);
    p.line(26, 29, 20, 32, 3, 3)
      .line(20, 32, 22, 38, 3, 2.4)
      .line(26, 29, 32, 32, 3, 3)
      .line(32, 32, 30, 36, 3, 2.4);
    p.line(16, 41, 35, 36, 3, 2).disc(20, 42, 1.6, 3).disc(33, 39, 1.6, 3);
    if (p.wide) {
      p.area((x, y) => (x < 0 || x >= W) && y < 43, fade(0.15, 1.1)).area(
        (x, y) => (x < 0 || x >= W) && y > 42 && y < 45,
        2,
      );
      p.area((x, y) => (x < 0 || x >= W) && (y === 33 || (mod(x, 13) === 0 && y > 33)) && y < 43, 3);
      for (const x of [-30, -70, 82, 124])
        p.disc(x, 24, 2.6, 3)
          .rect(x - 2, 27, 5, 10, 3)
          .rect(x - 2, 36, 2, 7, 3)
          .rect(x + 1, 36, 2, 7, 3)
          .line(x + 2, 28, x + 6, 21, 3, 1.6);
    }
  },
  slope(p) {
    p.all(fade(0.1, 0.8)).disc(12, 14, 6, 2);
    p.below((x) => 24 - x * 0.25 + abs(mod(x + 5, 20) - 10) * 0.8, mix(0.5, 0, 1));
    p.area(
      (x, y) => y > 24 - x * 0.25 + abs(mod(x + 5, 20) - 10) * 0.8 && y < 27 - x * 0.25 + sin(x * 1.4) * 2,
      2,
    );
    p.below(
      (x) => 38 + x * 0.42 + sin(x * 0.2),
      mix((x, y) => 0.95 - (y - 40) / 70, 1, 2),
    );
    p.area((x, y) => y > 40 && abs(y - 46 - x * 0.42 - sin(x * 0.18) * 3) < 0.7 && x < 26, 1);
    p.area((x, y) => y > 40 && abs(y - 49 - x * 0.42 - sin(x * 0.18) * 3) < 0.7 && x < 26, 1);
    p.disc(35, 33, 3, 3)
      .line(34, 37, 29, 44, 3, 5)
      .line(33, 38, 41, 42, 3, 2)
      .line(41, 42, 43, 50, 3)
      .line(31, 38, 24, 40, 3, 2)
      .line(24, 40, 20, 47, 3);
    p.line(29, 44, 35, 48, 3, 3.4)
      .line(35, 48, 31, 54, 3, 3)
      .line(18, 48, 42, 59, 3, 1.8)
      .line(42, 59, 45, 58, 3, 1.4);
    p.area(
      (x, y) => x < 24 && y > 42 && y < 56 && hypot(x - 20, y - 52) < 8 && scatter(x * 3 + y * 11) > 0.62,
      2,
    );
    pine(p, 50, 34, 20);
    pine(p, 5, 52, 18);
    p.line(14, 56, 14, 68, 3, 1.4).shape(
      [
        [15, 56],
        [22, 58],
        [15, 62],
      ],
      3,
    );
  },
} satisfies Record<string, Painting>;

const puzzle = {
  glyphs(p) {
    p.all(3)
      .rect(4, 4, 48, 67, mix(0.3, 0, 1))
      .ring(28, 37, 60, 34, 3);
    p.rect(6, 6, 44, 63, 3);
    const lit = [1, 5, 6, 10];
    for (let i = 0; i < 12; i++) {
      const x = 8 + (i % 3) * 14;
      const y = 8 + floor(i / 3) * 15;
      const on = lit.includes(i);
      const ink: Shade = on ? 3 : 1;
      p.rect(x, y, 12, 13, on ? 2 : 3).rect(x + 1, y + 1, 10, 11, on ? 2 : 0);
      const cx = x + 5.5;
      const cy = y + 6;
      if (i % 4 === 0) p.ring(cx, cy, 4.3, 2.6, ink);
      else if (i % 4 === 1)
        p.shape(
          [
            [cx - 4, cy + 4],
            [cx + 0.5, cy - 4],
            [cx + 5, cy + 4],
          ],
          ink,
        );
      else if (i % 4 === 2)
        p.shape(
          [
            [cx - 4, cy + 0.5],
            [cx + 0.5, cy - 4],
            [cx + 5, cy + 0.5],
            [cx + 0.5, cy + 5],
          ],
          ink,
        ).rect(cx, cy, 1, 1, on ? 2 : 0);
      else p.area((px, py) => abs(px - cx) < 5 && abs(py - cy) < 4 && (py - y) % 3 === 1, ink);
    }
    if (p.wide) {
      p.sides(3);
      for (let i = 0; i < 100; i++) {
        const column = floor(i / 4) - 10;
        const x = 8 + column * 14;
        if (column >= 0 && column < 3) continue;
        const y = 8 + (i % 4) * 15;
        const kind = floor(scatter(i + 7) * 4);
        const on = scatter(i + 90) > 0.8;
        const ink: Shade = on ? 3 : 1;
        p.rect(x, y, 12, 13, on ? 2 : 3).rect(x + 1, y + 1, 10, 11, on ? 2 : 0);
        const cx = x + 5.5;
        const cy = y + 6;
        if (kind === 0) p.ring(cx, cy, 4.3, 2.6, ink);
        else if (kind === 1)
          p.shape(
            [
              [cx - 4, cy + 4],
              [cx + 0.5, cy - 4],
              [cx + 5, cy + 4],
            ],
            ink,
          );
        else if (kind === 2)
          p.shape(
            [
              [cx - 4, cy + 0.5],
              [cx + 0.5, cy - 4],
              [cx + 5, cy + 0.5],
              [cx + 0.5, cy + 5],
            ],
            ink,
          );
        else p.area((px, py) => abs(px - cx) < 5 && abs(py - cy) < 4 && (py - y) % 3 === 1, ink);
      }
    }
  },
  maze(p) {
    p.all(3);
    const rows = [
      '###########',
      '#.....#...#',
      '#.###.#.#.#',
      '#.#...#.#.#',
      '#.#.###.#.#',
      '#.#.....#.#',
      '#.#######.#',
      '#.#...#...#',
      '#.#.#.#.###',
      '#...#.#...#',
      '#####.###.#',
      '#...#.....#',
      '#.#.#####.#',
      '#.#.......#',
      '###########',
    ];
    rows.forEach((row, y) =>
      [...row].forEach((wall, x) => {
        const left = x * 5 + 1;
        const top = y * 5;
        if (wall === '#')
          p.rect(left, top, 5, 4, 1)
            .rect(left, top, 5, 1, 2)
            .rect(left, top + 4, 5, 1, 3);
        else
          p.rect(
            left,
            top,
            5,
            5,
            mix((cx, cy) => 0.75 - hypot(cx - 28, cy - 57) / 60, 3, 0),
          );
      }),
    );
    for (const [x, y, width, height] of [
      [8, 8, 1, 40],
      [8, 47, 11, 1],
      [18, 37, 1, 11],
      [18, 37, 9, 1],
    ])
      p.rect(x, y, width, height, 2);
    p.stamp(46, 65, ['.222.', '2...2', '.222.', '..2..', '..22.']);
    p.stamp(25, 35, ['.22.', '.22.', '2222', '.22.', '.22.']);
    if (p.wide) {
      for (let column = floor(p.left / 5) - 1; column < p.right / 5; column++) {
        if (column >= 0 && column < 11) continue;
        for (let row = 0; row < 15; row++) {
          const left = column * 5 + 1;
          const edge = row === 0 || row === 14;
          const post = row % 2 === 0 && column % 2 === 0;
          const side = scatter(floor(column / 2) * 31 + floor(row / 2) * 17) > 0.5;
          const wall = edge || post || (row % 2 === 0 ? side : column % 2 === 0 && !side);
          if (wall)
            p.rect(left, row * 5, 5, 4, 1)
              .rect(left, row * 5, 5, 1, 2)
              .rect(left, row * 5 + 4, 5, 1, 3);
          else p.rect(left, row * 5, 5, 5, mix(0.2, 3, 0));
        }
      }
    }
  },
  stairs(p) {
    p.all(fade(0.7, 0.1));
    const cube = (x: number, y: number, size: number, height: number) => {
      p.shape(
        [
          [x, y],
          [x + size, y - size / 2],
          [x + size * 2, y],
          [x + size, y + size / 2],
        ],
        2,
      );
      p.shape(
        [
          [x, y],
          [x + size, y + size / 2],
          [x + size, y + size / 2 + height],
          [x, y + height],
        ],
        1,
      );
      p.shape(
        [
          [x + size, y + size / 2],
          [x + size * 2, y],
          [x + size * 2, y + height],
          [x + size, y + size / 2 + height],
        ],
        3,
      );
      p.line(x, y, x + size, y + size / 2, 3).line(x, y, x + size, y - size / 2, 3);
    };
    cube(35, 16, 8, 60);
    for (let i = 0; i < 5; i++) cube(29 - i * 6, 22 + i * 7, 7, 60);
    cube(13, 56, 7, 20);
    cube(20, 60, 7, 20);
    cube(27, 63, 7, 20);
    cube(36, 60, 9, 20);
    p.rect(39, 4, 8, 13, 3).disc(43, 5, 4, 3).rect(41, 6, 5, 11, 2).disc(43, 6, 2.4, 2);
    p.stamp(15, 29, ['.33.', '.33.', '3333', '3333', '.33.', '.33.', '.3.3']);
    p.disc(10, 13, 6, 1).disc(10, 13, 4.5, 2);
    if (p.wide) {
      for (const [x, y, size, steps] of [
        [-30, 34, 7, 5],
        [-88, 22, 8, 6],
        [104, 26, 7, 5],
        [150, 20, 8, 6],
      ]) {
        for (let i = 0; i < steps; i++) cube(x - i * 6, y + i * 7, size, 60);
      }
    }
  },
  jigsaw(p) {
    p.all(fade(0.05, 0.9));
    p.disc(38, 17, 8, 2)
      .below((x) => 40 - abs(mod(x + 7, 28) - 14) * 1.1, mix(0.45, 0, 1))
      .below(wave(54, 1, 0.15, 2), mix(0.15, 0, 1));
    const edge = (along: number, across: number, flip: number) => {
      const t = ((along % 19) + 19) % 19;
      return abs(across + flip * 2.4) < 9 && hypot(t - 9, across - flip * 3) < 3.4;
    };
    const findPiece = (x: number, y: number) => {
      let column = floor(x / 19);
      let row = floor(y / 19);
      // Only the two nearest edges can reach this cell.
      for (const i of [floor(x / 19), floor(x / 19) + 1]) {
        if (!p.wide && (i < 1 || i > 2)) continue;
        if (edge(y, x - i * 19, mod(i + floor(y / 19), 2) ? 1 : -1))
          column = mod(i + floor(y / 19), 2) ? i - 1 : i;
      }
      for (let i = 1; i < 4; i++)
        if (edge(x, y - i * 19, mod(i + floor(x / 19), 2) ? 1 : -1))
          row = mod(i + floor(x / 19), 2) ? i - 1 : i;
      return column * 10 + row;
    };
    const found = new Map<number, number>();
    const piece = (x: number, y: number) => {
      const key = x * 100 + y;
      const known = found.get(key) ?? findPiece(x, y);
      found.set(key, known);
      return known;
    };
    p.area((x, y) => piece(x, y) === 21 || piece(x, y) === 2, mix(0.12, 3, 0));
    p.area((x, y) => piece(x, y) !== piece(x + 1, y) || piece(x, y) !== piece(x, y + 1), 3);
    p.area(
      (x, y) =>
        (piece(x, y) !== piece(x - 1, y) || piece(x, y) !== piece(x, y - 1)) &&
        piece(x, y) !== 21 &&
        piece(x, y) !== 2 &&
        y > 0 &&
        (p.wide || x > 0),
      2,
    );
  },
} satisfies Record<string, Painting>;

const strategy = {
  hexes(p) {
    p.all(0);
    for (let row = -1; row < 8; row++) {
      for (let column = p.wide ? -12 : -1; column < (p.wide ? 16 : 5); column++) {
        const cx = column * 15 + (row % 2 ? 7.5 : 0) + 6;
        const cy = row * 11 + 6;
        const hex = (r: number): Point[] =>
          [0, 1, 2, 3, 4, 5].map((i) => [cx + sin((i * PI) / 3) * r, cy + cos((i * PI) / 3) * r * 0.86]);
        const kind = scatter(row * 7 + column * 13 + 2);
        p.shape(hex(9), 3).shape(hex(7.8), kind > 0.66 ? 1 : kind > 0.33 ? mix(0.5, 0, 1) : mix(0.12, 0, 1));
        if (kind > 0.78)
          p.shape(
            [
              [cx - 4, cy + 3],
              [cx, cy - 5],
              [cx + 4, cy + 3],
            ],
            3,
          ).shape(
            [
              [cx - 1.5, cy - 2],
              [cx, cy - 5],
              [cx + 1.5, cy - 2],
            ],
            2,
          );
        else if (kind > 0.66)
          for (const dx of [-3, 0, 3])
            p.shape(
              [
                [cx + dx - 2, cy + 3],
                [cx + dx, cy - 2],
                [cx + dx + 2, cy + 3],
              ],
              3,
            );
        else if (kind < 0.33)
          p.area((x, y) => abs(x - cx) < 5 && abs(y - cy) < 3 && y % 3 === 0 && (x + y) % 5 < 2, 1, [
            cx - 5,
            cy - 3,
            cx + 5,
            cy + 3,
          ]);
      }
    }
    for (const [x, y] of [
      [20, 21],
      [35, 43],
      [14, 54],
    ]) {
      p.disc(x + 1, y + 13, 4, 3, 2)
        .rect(x, y - 2, 2, 15, 3)
        .rect(x + 2, y - 2, 10, 8, 3)
        .rect(x + 2, y - 1, 9, 6, 2);
    }
    if (p.wide) {
      for (const [x, y] of [
        [-24, 32],
        [-70, 21],
        [80, 43],
        [125, 32],
      ]) {
        p.disc(x + 1, y + 13, 4, 3, 2)
          .rect(x, y - 2, 2, 15, 3)
          .rect(x + 2, y - 2, 10, 8, 3)
          .rect(x + 2, y - 1, 9, 6, 2);
      }
    }
  },
  chess(p) {
    p.all(glow(28, 26, p.wide ? 120 : 48, 1.15));
    p.area(
      (x, y) => y > 50,
      (x, y) => ((floor(((x - 28) * 16) / (y - 36) / 7 + 50) + floor(120 / (y - 40))) % 2 ? 1 : 0),
    );
    p.disc(17, 66, 11, 3, 2.8)
      .disc(17, 63, 9, 3, 2.6)
      .shape(
        [
          [12, 62],
          [15, 35],
          [20, 35],
          [23, 62],
        ],
        3,
      )
      .rect(10, 32, 15, 3, 3);
    p.shape(
      [
        [11, 32],
        [9, 20],
        [14, 25],
        [17, 17],
        [21, 25],
        [26, 20],
        [24, 32],
      ],
      3,
    )
      .disc(17, 15, 2.4, 3)
      .disc(9, 19, 1.7, 3)
      .disc(26, 19, 1.7, 3);
    p.rect(14, 38, 1, 22, 1).rect(12, 30, 10, 1, 1);
    p.disc(41, 69, 10, 3, 2.8)
      .disc(41, 66, 8.6, 2, 2.6)
      .shape(
        [
          [34, 65],
          [38, 52],
          [35, 47],
          [30, 49],
          [29, 45],
          [36, 37],
          [37, 33],
          [40, 36],
          [46, 42],
          [48, 53],
          [48, 65],
        ],
        3,
      );
    p.shape(
      [
        [35, 64],
        [39, 52],
        [37, 45],
        [31, 47],
        [31, 45],
        [37, 38],
        [39, 38],
        [45, 43],
        [47, 53],
        [47, 64],
      ],
      2,
    )
      .rect(37, 41, 1, 1, 3)
      .line(43, 42, 45, 60, 1);
    if (p.wide) {
      for (const [x, y, light] of [
        [-22, 66, 0],
        [-52, 60, 1],
        [-84, 66, 0],
        [72, 62, 1],
        [100, 66, 0],
        [134, 61, 1],
      ]) {
        const fill: Shade = light ? 2 : 3;
        p.disc(x, y, 8, 3, 2.8)
          .disc(x, y - 1, 7, fill, 2.8)
          .shape(
            [
              [x - 6, y - 2],
              [x - 2.5, y - 17],
              [x + 3.5, y - 17],
              [x + 7, y - 2],
            ],
            3,
          );
        p.shape(
          [
            [x - 4.5, y - 2],
            [x - 1.5, y - 17],
            [x + 2.5, y - 17],
            [x + 5.5, y - 2],
          ],
          fill,
        )
          .disc(x, y - 21, 5.4, 3)
          .disc(x, y - 21, 4.4, fill)
          .rect(x - 4, y - 17, 9, 1, 3);
      }
    }
  },
  army(p) {
    p.all(fade(0, 0.85)).disc(28, 30, 9, 2);
    p.below(wave(46, 0, 0.16, 3), mix(0.4, 0, 1));
    for (const [x, y] of [
      [7, 13],
      [41, 9],
      ...(p.wide
        ? [
            [-34, 11],
            [-74, 15],
            [-108, 10],
            [78, 14],
            [114, 9],
            [150, 13],
          ]
        : []),
    ]) {
      p.rect(x + 3, y - 3, 2, 62, 3)
        .rect(x - 3, y, 14, 2, 3)
        .shape(
          [
            [x - 3, y + 2],
            [x + 11, y + 2],
            [x + 11, y + 24],
            [x + 4, y + 18],
            [x - 3, y + 24],
          ],
          3,
        );
      p.shape(
        [
          [x - 2, y + 2],
          [x + 10, y + 2],
          [x + 10, y + 21],
          [x + 4, y + 16.5],
          [x - 2, y + 21],
        ],
        1,
      )
        .disc(x + 4, y + 9, 3.6, 3)
        .disc(x + 4, y + 9, 2, 2);
    }
    const rank = (y: number, gap: number, size: number, start: number) => {
      for (let x = start - gap * ceil((start - p.left) / gap); x < p.right + 6; x += gap) {
        p.line(x + size + 1, y - size * 5, x + size + 1, y + 8, 3).rect(x + size, y - size * 5, 3, 2, 2);
        p.disc(x, y, size + 1, 1)
          .disc(x, y, size, 3)
          .rect(x - size - 1, y + size, size * 2 + 3, 40, 3)
          .rect(x - size + 1, y, size * 2 - 1, 1, 2);
      }
    };
    rank(48, 9, 2, 3);
    rank(57, 12, 3, -1);
    rank(67, 16, 4, 6);
  },
  chart(p) {
    p.all(mix(0.08, 2, 1));
    p.area(
      (x, y) =>
        x < 2 + sin(y * 0.7) || x > 53 + sin(y * 0.5) || y < 2 + sin(x * 0.6) || y > 72 + sin(x * 0.8),
      3,
    );
    p.area(
      (x, y) => x > 3 && x < 52 && y > 3 && y < 71 && (x % 12 === 4 || y % 12 === 4) && (x + y) % 2 === 0,
      1,
    );
    if (p.wide) {
      p.all(mix(0.08, 2, 1));
      p.area((x, y) => y < 2 + sin(x * 0.6) || y > 72 + sin(x * 0.8), 3);
      p.area((x, y) => y > 3 && y < 71 && (mod(x, 12) === 4 || y % 12 === 4) && (x + y) % 2 === 0, 1);
    }
    const land = (cx: number, cy: number, r: number, turn: number) => {
      const reach = (x: number, y: number) => {
        const angle = atan2(y - cy, x - cx);
        return (
          hypot(x - cx, y - cy) - r - sin(angle * 3 + turn) * r * 0.2 - sin(angle * 5 + turn * 2) * r * 0.12
        );
      };
      const box = around(cx, cy, r * 1.4 + 2, 1);
      p.area((x, y) => reach(x, y) < 1.2, 3, box).area(
        (x, y) => reach(x, y) < 0,
        mix((x, y) => 0.5 + (x - cx) / (r * 4), 0, 1),
        box,
      );
    };
    land(17, 20, 11, 0.6);
    land(41, 45, 10, 2);
    land(13, 58, 7, 4);
    p.shape(
      [
        [12, 22],
        [16, 14],
        [20, 22],
      ],
      3,
    )
      .shape(
        [
          [17, 23],
          [21, 17],
          [25, 23],
        ],
        3,
      )
      .rect(15, 16, 2, 2, 2);
    for (const [x, y] of [
      [14, 53],
      [19, 49],
      [25, 47],
      [29, 42],
      [30, 36],
      [34, 32],
      [39, 33],
      [42, 38],
    ])
      p.rect(x, y, 2, 2, 3);
    p.line(38, 43, 45, 50, 2, 2.4).line(45, 43, 38, 50, 2, 2.4);
    p.shape(
      [
        [43, 8],
        [45, 15],
        [43, 22],
        [41, 15],
      ],
      3,
    )
      .shape(
        [
          [36, 15],
          [43, 13],
          [50, 15],
          [43, 17],
        ],
        3,
      )
      .rect(43, 14, 1, 2, 2);
    p.stamp(28, 59, ['...3...', '..33...', '.333.3.', '3333.33', '...3...', '3333333', '.33333.']);
    if (p.wide) {
      land(-30, 30, 14, 1.2);
      land(-72, 50, 12, 3);
      land(-98, 20, 13, 5);
      land(80, 24, 13, 0.3);
      land(112, 50, 15, 2.6);
      land(150, 22, 12, 4.4);
      for (let i = 0; i < 9; i++)
        p.rect(58 + i * 5, 40 + round(sin(i * 0.8) * 4), 2, 2, 3).rect(
          -54 + i * 5,
          58 - round(sin(i * 0.7) * 4),
          2,
          2,
          3,
        );
      p.shape(
        [
          [-34, 32],
          [-29, 23],
          [-24, 32],
        ],
        3,
      )
        .shape(
          [
            [108, 52],
            [113, 43],
            [118, 52],
          ],
          3,
        )
        .shape(
          [
            [116, 54],
            [120, 47],
            [124, 54],
          ],
          3,
        );
    }
  },
} satisfies Record<string, Painting>;

const cozy = {
  farm(p) {
    p.all(fade(0.1, 1)).disc(12, 17, 7, 2);
    cloud(p, 34, 12, 3, 1);
    p.below(wave(38, 1, 0.13, 3), mix(0.4, 0, 1));
    if (p.wide) {
      for (const [x, r] of [
        [-20, 6],
        [-44, 8],
        [-60, 6],
        [-98, 8],
        [70, 7],
        [88, 5],
        [120, 8],
        [148, 6],
      ])
        p.rect(x, 40, 2, 14, 3).disc(x + 0.5, 38, r, 3);
    }
    p.rect(27, 33, 22, 20, 3)
      .shape(
        [
          [24, 34],
          [29, 24],
          [38, 19],
          [47, 24],
          [52, 34],
        ],
        3,
      )
      .line(25, 33, 30, 24, 2)
      .line(30, 24, 38, 20, 2)
      .line(38, 20, 46, 24, 2)
      .line(46, 24, 51, 33, 2);
    p.rect(33, 41, 10, 12, 2)
      .line(33, 41, 42, 52, 3)
      .line(42, 41, 33, 52, 3)
      .rect(36, 28, 5, 5, 2)
      .rect(38, 28, 1, 5, 3);
    p.rect(10, 30, 9, 23, 3)
      .disc(14, 30, 4.8, 3)
      .rect(12, 32, 1, 20, 1)
      .rect(11, 38, 7, 1, 1)
      .rect(11, 45, 7, 1, 1);
    p.band(53, 22, (x, y) => (floor(((x - 28) * 9) / (y - 40) + 60) % 3 === 0 ? 3 : 1));
    p.area(
      (x, y) => y > 55 && floor(((x - 28) * 9) / (y - 40) + 60) % 3 === 1 && floor(140 / (y - 44)) % 2 === 0,
      2,
    );
    p.rect(0, 50, 25, 1, 2)
      .area((x, y) => x < 25 && x % 5 === 1 && y > 46 && y < 54, 2)
      .rect(0, 47, 25, 1, 2);
    if (p.wide) {
      p.sides((x, y) => p.cells[y][x - p.left])
        .rect(p.left, 50, -p.left, 1, 2)
        .rect(p.left, 47, -p.left, 1, 2)
        .area((x, y) => x < 0 && mod(x, 5) === 1 && y > 46 && y < 54, 2);
    }
  },
  campfire(p) {
    p.all(fade(0, 0.55)).stars(26, 33, 32);
    p.area((x, y) => hypot(x - 32, (y - 58) * 0.9) < 27, glow(32, 58, 32, 1.25));
    for (const [x, top, height] of [
      [4, 18, 38],
      [14, 28, 28],
      [50, 14, 42],
      [41, 26, 28],
    ])
      pine(p, x, top, height);
    p.shape(
      [
        [2, 61],
        [15, 37],
        [28, 61],
      ],
      1,
    )
      .shape(
        [
          [15, 37],
          [28, 61],
          [20, 61],
        ],
        3,
      )
      .shape(
        [
          [9, 61],
          [15, 44],
          [18, 61],
        ],
        2,
      )
      .line(15, 37, 15, 34, 3);
    p.below((x) => 60 + sin(x * 0.5), 3);
    p.disc(38, 65, 15, mix(0.4, 3, 1), 3.4);
    p.shape(
      [
        [33, 63],
        [32, 55],
        [36, 57],
        [38, 46],
        [42, 54],
        [44, 52],
        [44, 60],
        [42, 63],
      ],
      2,
    ).shape(
      [
        [36, 63],
        [38, 55],
        [41, 63],
      ],
      1,
    );
    p.line(32, 65, 45, 61, 3, 2.4).line(32, 61, 45, 65, 3, 2.4);
    for (const [x, y] of [
      [36, 41],
      [41, 36],
      [38, 30],
      [43, 43],
    ])
      p.rect(x, y, 1, 1, 2);
    if (p.wide) {
      pines(p, 15, 63, 42);
    }
  },
  windowsill(p) {
    p.all(mix((_, y) => (y > 55 ? 0.1 : 0.3), 0, 1));
    p.rect(8, 7, 40, 44, 3).rect(10, 9, 36, 40, fade(0.4, 1.3)).disc(36, 21, 6, 2);
    p.area((x, y) => x > 9 && x < 46 && y < 49 && y > 41 - abs(mod(x + 3, 18) - 9) * 0.6, mix(0.5, 0, 1));
    p.rect(27, 9, 2, 40, 3).rect(10, 28, 36, 2, 3);
    p.shape(
      [
        [4, 4],
        [15, 4],
        [12, 30],
        [4, 46],
      ],
      mix(0.4, 1, 2),
    )
      .shape(
        [
          [52, 4],
          [41, 4],
          [44, 30],
          [52, 46],
        ],
        mix(0.4, 1, 2),
      )
      .rect(2, 2, 52, 3, 3);
    p.rect(3, 51, 50, 4, 2).rect(3, 55, 50, 2, 3);
    p.shape(
      [
        [13, 41],
        [21, 41],
        [20, 51],
        [14, 51],
      ],
      3,
    ).rect(13, 42, 8, 1, 1);
    for (const [x, y] of [
      [10, 33],
      [14, 28],
      [19, 27],
      [24, 32],
    ])
      p.line(17, 41, x, y, 3).disc(x, y, 2.6, 3);
    p.disc(37, 45, 6.6, 3)
      .rect(31, 45, 13, 6, 3)
      .disc(34, 35, 4.6, 3)
      .shape(
        [
          [30, 35],
          [30, 27],
          [34, 31],
        ],
        3,
      )
      .shape(
        [
          [34, 31],
          [38, 27],
          [38, 35],
        ],
        3,
      )
      .line(43, 49, 49, 48, 3, 2)
      .line(49, 48, 49, 42, 3, 2);
    p.rect(8, 62, 14, 3, 1)
      .rect(9, 65, 12, 3, 2)
      .rect(7, 68, 15, 3, 1)
      .rect(36, 62, 9, 9, 2)
      .ring(46, 66, 3.4, 2, 2)
      .area((x, y) => y > 56 && y < 61 && abs(x - 40 - sin(y * 1.3) * 1.2) < 0.8, 1)
      .band(71, 4, 3);
    if (p.wide) {
      p.band(71, 4, 3);
      for (const x of [-46, 70]) {
        p.rect(x, 12, 30, 24, 3)
          .rect(x + 2, 14, 26, 20, fade(0.3, 1.2))
          .disc(x + 19, 21, 4, 2)
          .area((cx, cy) => cy > 30 - abs(mod(cx - x, 14) - 7) * 0.9, 3, [x + 2, 14, x + 27, 32]);
      }
      for (const x of [-104, 114]) {
        for (const y of [20, 40, 60]) {
          p.rect(x, y, 46, 2, 2).rect(x, y + 2, 46, 2, 3);
          for (let i = 0; i < 13; i++) {
            const tall = 8 + floor(scatter(x + y + i) * 6);
            if (scatter(i * 3 + y) > 0.2)
              p.rect(x + 2 + i * 3, y - tall, 2, tall, scatter(i + y * 2) > 0.7 ? 2 : i % 2 ? 1 : 3);
          }
        }
      }
    }
  },
  town(p) {
    p.all(fade(0.25, 0.9)).disc(43, 14, 6, 2);
    cloud(p, 8, 15, 2.6, 1);
    p.below(wave(38, 2, 0.12, 3), mix(0.55, 0, 1));
    p.line(12, 18, 12, 46, 3, 2.4)
      .line(3, 20, 30, 20, 3, 1.6)
      .line(12, 14, 28, 20, 3)
      .line(12, 14, 4, 20, 3)
      .line(27, 20, 27, 29, 3)
      .rect(25, 29, 5, 4, 3);
    const house = (x: number, y: number, width: number, height: number) => {
      p.rect(x, y, width, height, 3)
        .shape(
          [
            [x - 2, y],
            [x + width / 2, y - 7],
            [x + width + 2, y],
          ],
          3,
        )
        .line(x - 1, y - 1, x + width / 2, y - 7, 2)
        .line(x + width / 2, y - 7, x + width + 1, y - 1, 2);
      for (let dx = 2; dx < width - 2; dx += 4) p.rect(x + dx, y + 3, 2, 3, 2);
    };
    house(3, 47, 11, 12);
    house(34, 42, 17, 16);
    house(18, 44, 12, 14);
    p.rect(40, 51, 4, 7, 2);
    p.below(() => 57, mix(0.35, 0, 1)).shape(
      [
        [20, 58],
        [30, 58],
        [46, 75],
        [10, 75],
      ],
      3,
    );
    p.area((x, y) => y > 58 && abs(x - 25 - (y - 58) * 0.18) < 0.8 && y % 5 < 3, 2);
    for (const [x, y, r] of [
      [5, 63, 4],
      [48, 62, 4],
      [52, 69, 5],
    ])
      p.rect(x, y, 2, 8, 3)
        .disc(x + 0.5, y, r, 3)
        .disc(x - 1, y - 1, r * 0.4, 1);
    if (p.wide) {
      house(-24, 46, 15, 12);
      house(-50, 42, 17, 16);
      house(-74, 47, 12, 11);
      house(-102, 43, 18, 15);
      house(66, 46, 13, 12);
      house(90, 41, 18, 17);
      house(118, 47, 12, 11);
      house(140, 43, 18, 15);
      for (const x of [-32, -58, -84, 60, 84, 112, 134]) p.rect(x, 52, 2, 8, 3).disc(x + 0.5, 50, 5, 3);
    }
  },
} satisfies Record<string, Painting>;

const ridge = (x: number, base: number, phase: number, frequency: number) =>
  base + sin(x * frequency + phase) * 3 + sin(x * frequency * 2.3 + phase * 2) * 2;

/** The first four scenes, drawn one cell at a time. */
const first = {
  door(x, y, { put, dither }) {
    const dx = x - W / 2;
    dither(max(0, 1 - hypot(dx, y - H * 0.62) / (H * 0.72)) * 1.15, 0, 1);

    const half = H * 0.13;
    const top = H * 0.42;
    const bottom = H * 0.8;
    const insideArch = (r: number) => abs(dx) < r && y < bottom && (y > top || hypot(dx, y - top) < r);
    if (insideArch(half + 3)) put(3);
    if (insideArch(half)) dither(1.1 - (bottom - y) / (H * 0.75), 1, 2);

    if (y >= bottom) {
      if (abs(dx) < half + (y - bottom) * 1.1) dither(0.85 - (y - bottom) / (H * 0.24), 3, 2);
      else put(3);
    }

    const ceiling =
      H * 0.1 + abs(sin(x * 0.55)) * H * 0.09 + (x % 7 === 0 ? 4 : 0) + max(0, abs(dx) - W * 0.32) * 1.6;
    if (y < ceiling) put(3);
    const floorLine = H * 0.93 - max(0, abs(dx) - W * 0.3) * 1.5 - abs(sin(x * 0.8)) * 3;
    if (y > floorLine && abs(dx) > W * 0.24) put(3);
  },

  light(x, y, { put, dither }) {
    const horizon = H * 0.66;
    const lampX = Math.round(W * 0.34);
    const lampY = H * 0.27;
    const fromLamp = abs(x - lampX);

    if (y < horizon) {
      dither((y / H) * 0.95, 0, 1);
      const slope = (y - lampY) / (x - lampX);
      if (x > lampX + 2 && slope > -0.05 && slope < 0.32) dither(0.95 - ((x - lampX) / W) * 0.8, 1, 2);
    } else {
      dither(0.8 - (y - horizon) / (H * 0.4), 0, 1);
      if ((y - floor(horizon)) % 3 === 0 && sin(x * 0.9 + y * 2.1) > 0.35 && x > W * 0.42) put(2);
    }

    const tower = 2.5 + (y - lampY) * 0.07;
    if (y > lampY + 3 && y < H * 0.75 && fromLamp < tower) {
      put(floor((y - lampY) / 6) % 2 ? 3 : 2);
      if (x > lampX + tower * 0.3) put(3);
    }
    if (y >= lampY - 2 && y <= lampY + 2 && fromLamp < 3) put(2);
    if (y === Math.round(lampY + 3) && fromLamp < 5) put(3);
    if (y > lampY - 5 && y < lampY - 2 && fromLamp < 4) put(3);

    if (y > H * 0.72 + ((fromLamp + 3) / (W * 0.32)) ** 2 * H * 0.2 + sin(x)) put(3);
  },

  peaks(x, y, { put, dither }) {
    dither((y / H) * 1.25, 0, 1);
    if (hypot(x - W * 0.68, y - H * 0.3) < H * 0.115) put(2);

    const slope = H * 0.36 + abs(x - W * 0.36) * 1.15 + sin(x * 1.3) * 1.5;
    if (y > slope) {
      put(0);
      if (y < slope + 7 + sin(x * 1.9) * 4 && y < H * 0.56) put(2);
      else if (x < W * 0.36) dither(0.35, 0, 1);
      if (y > H * 0.66) dither((y / H - 0.6) * 2.4, 0, 1);
    }
    if (y > ridge(x, H * 0.84, 1, 0.16)) put(3);
  },

  trees(x, y, { put, dither }) {
    dither(1.05 - abs(y / H - 0.62) * 1.7, 0, 1);
    if (hypot(x - W * 0.5, y - H * 0.52) < H * 0.13) put(2);

    const ground = ridge(x, H * 0.78, 2, 0.09);
    if (y > ground) dither(0.45 - (y - ground) / (H * 0.3), 3, 0);

    // Center x, center y and size of each crown.
    for (const [cx, cy, size] of [
      [0.14, 0.34, 0.2],
      [0.88, 0.3, 0.22],
      [0.66, 0.62, 0.075],
      [0.36, 0.63, 0.065],
    ]) {
      const dx = x - W * cx;
      const dy = y - H * cy;
      const crown = H * size + sin(Math.atan2(dy, dx) * 7) * H * size * 0.14;
      if (hypot(dx, dy * 1.1) < crown) {
        put(3);
        const big = size > 0.1;
        if (big && dx * (cx < 0.5 ? 1 : -1) > crown * 0.35) dither(0.4, 3, 1);
        if (big && (x * 7 + y * 13) % 47 === 0) put(2);
      }
      if (abs(dx) < H * size * 0.13 + 0.4 && dy > 0 && y < H * (0.8 + size * 0.5)) put(3);
    }
  },
} satisfies Record<string, Scene>;

const paintings = {
  ...adventure,
  ...rpg,
  ...platformer,
  ...action,
  ...horror,
  ...mystery,
  ...scifi,
  ...racing,
  ...sports,
  ...puzzle,
  ...strategy,
  ...cozy,
};

/** Paints the whole picture the first time a cell is asked for. */
const cellByCell = (paint: Painting): Scene => {
  let picture: Picture | undefined;
  return (x, y, { put }) => {
    if (!picture) {
      picture = new Picture();
      paint(picture);
    }
    put(picture.cells[y][x]);
  };
};

type Name = keyof typeof first | keyof typeof paintings;

/** What the first four scenes have beside them in a banner. The others draw their own. */
const firstSides: Partial<Record<string, Painting>> = {
  door(p) {
    for (const x of [-26, -66, -104, 82, 122, 160]) {
      p.area((cx, cy) => hypot(cx - x, cy - 34) < 26, glow(x, 34, 26, 0.95, 3, 1));
      p.rect(x - 1, 34, 3, 12, 3)
        .disc(x, 31, 3.4, 2, 0.8)
        .rect(x, 26, 1, 3, 2);
      p.rect(x + 14, 0, 7, H, 3)
        .rect(x + 12, 10, 11, 4, 3)
        .rect(x + 12, 64, 11, 11, 3);
    }
    p.area((x, y) => (x < 0 || x >= W) && y > 66, 3);
  },
  light(p) {
    p.area(
      (x, y) => x > 60 && (y - 20) / (x - 19) > -0.05 && (y - 20) / (x - 19) < 0.32 && y < 49,
      mix((x, y) => max((y / H) * 0.95, 1.1 - (x - 60) / 70), 0, 1),
    );
    for (const [x, size] of [
      [-46, 1],
      [-84, 0.7],
    ] as const) {
      p.shape(
        [
          [x, 50 - 12 * size],
          [x, 49],
          [x - 7 * size, 49],
        ],
        2,
      ).rect(x - 8 * size, 49, 15 * size, 2, 3);
    }
  },
  peaks(p) {
    for (const [cx, top, steep] of [
      [-52, 36, 0.8],
      [-96, 28, 1],
      [98, 34, 0.85],
      [146, 26, 0.95],
    ]) {
      const slope: Along = (x) => top + abs(x - cx) * steep + sin(x * 1.3) * 1.5;
      p.area(
        (x, y) => y > slope(x) && y < 66,
        mix((x, y) => (x < cx ? 0.3 : 0) + max(0, y - 48) / 22, 0, 1),
      );
      p.area((x, y) => y > slope(x) && y < slope(x) + 6 + sin(x * 1.9) * 3 && y < top + 13, 2);
    }
    p.below((x) => 63 + sin(x * 0.16 + 1) * 3 + sin(x * 0.16 * 2.3 + 2) * 2, 3);
  },
  trees(p) {
    for (const [x, y, r] of [
      [-24, 34, 11],
      [-52, 26, 16],
      [-84, 36, 11],
      [-108, 26, 15],
      [76, 38, 10],
      [102, 26, 16],
      [136, 36, 12],
      [160, 24, 15],
    ]) {
      const box = around(x, y, r * 1.2 + 1, 1);
      p.area(
        (cx, cy) => hypot(cx - x, (cy - y) * 1.1) < r + sin(atan2(cy - y, cx - x) * 7) * r * 0.14,
        3,
        box,
      );
      p.rect(x - r * 0.14, y, r * 0.28 + 1, 62 - y, 3);
      p.area((cx, cy) => hypot(cx - x, cy - y) < r - 1 && mod(cx * 7 + cy * 13, 47) === 0, 2, box);
    }
  },
};

/** Paints a scene wider than a cover, for the banner. Returns rows of shades, from `left` up to `right`. */
export function paintWide(name: Name, left: number, right: number): Shade[][] {
  const picture = new Picture(left, right);
  if (name in paintings) paintings[name as keyof typeof paintings](picture);
  else {
    const scene = first[name as keyof typeof first];
    for (let y = 0; y < H; y++) {
      for (let x = left; x < right; x++) {
        scene(x, y, {
          put: (shade) => picture.set(x, y, shade),
          dither: (amount, a, b) => picture.set(x, y, mix(amount, a, b)(x, y)),
        });
      }
    }
  }
  firstSides[name]?.(picture);
  return picture.cells;
}

/** Names are saved with a game once its picture is picked, so never rename one. */
export const scenes = {
  ...first,
  ...Object.fromEntries(Object.entries(paintings).map(([name, paint]) => [name, cellByCell(paint)])),
} as Record<Name, Scene>;

export type SceneName = keyof typeof scenes;

/** Scenes that suit a genre. A scene can suit several, and a genre left out uses every scene. */
export const genreScenes: Partial<Record<Genre, readonly SceneName[]>> = {
  action: ['mech', 'blaze', 'duel', 'jets', 'train'],
  adventure: ['peaks', 'sail', 'bridge', 'ruins', 'chart'],
  fighting: ['duel', 'ringside', 'clash'],
  horror: ['manor', 'hallway', 'graves', 'eyes'],
  mystery: ['light', 'alley', 'train', 'keyhole'],
  platformer: ['islands', 'gears', 'ladders', 'hilltops'],
  puzzle: ['glyphs', 'maze', 'stairs', 'jigsaw'],
  racing: ['sundown', 'nightdrive', 'hairpin', 'gridstart'],
  rpg: ['door', 'castle', 'dragon', 'sword'],
  scifi: ['rings', 'launch', 'domes', 'spacewalk', 'starship'],
  shooter: ['starship', 'jets', 'blaze', 'mech'],
  simulation: ['farm', 'town', 'windowsill', 'campfire', 'trees'],
  sports: ['stadium', 'hoop', 'halfpipe', 'slope'],
  strategy: ['hexes', 'chess', 'army', 'chart'],
};
