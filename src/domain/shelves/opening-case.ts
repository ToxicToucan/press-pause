/**
 * The case that opens when a box is opened from its back. This knows nothing about games. It is two flat
 * trays with a spine between them, drawn from flat pieces like the boxes on the shelves: nothing here has
 * depth of its own, so each piece gets a matrix, and pieces that face away are left out.
 *
 * We look at the back of the box, so that half is the one that swings open. The other half holds the
 * booklet, which becomes the page of the game.
 */
import { clamp } from '@/domain/basics/clamp';
import { move, times, turnX, turnY, turnZ, type Matrix } from './bookcase';

type Size = { width: number; height: number };

/** From this width on each half becomes one side of the page. */
const twoPages = 640;
/** How wide a box is next to its height, and how deep one half of its case next to its width. */
export type CaseBuild = { shape: number; depth: number };
/** An everyday case. The player picked how thick it is. */
const everydayCase: CaseBuild = { shape: 56 / 75, depth: 0.15 };
/** A thinner one couldn't show where its halves meet, and a thicker one looks like a box. */
export const caseBuildOf = ([wide, high, deep]: readonly [number, number, number]): CaseBuild => ({
  shape: wide / high,
  depth: Math.max(0.075, Math.min(0.15, deep / wide / 2)),
});
const eyeAt = 1500;

export type CaseShape = {
  /** The back up close, and the page the booklet grows into. */
  near: Size;
  page: Size;
  /** The middle of the page, from the middle of the back. */
  shift: { x: number; y: number };
  /** Both halves become a side of the page. */
  isTwo: boolean;
  /** It lies on its side, on a tall screen, and stands on a wide one. The side that opens faces the player. */
  lies: boolean;
  /** Of the case once it is at arm's length, in points on the screen. */
  width: number;
  height: number;
  deep: number;
  edge: number;
  round: number;
};

/** How large the case is, and how it lies: side by side on a wide page, on its side on a narrow one. */
export function caseShape(
  near: Size,
  page: Size,
  shift: CaseShape['shift'],
  { shape, depth }: CaseBuild = everydayCase,
): CaseShape {
  const isTwo = page.width >= twoPages;
  const height = isTwo
    ? Math.min(page.height * 0.78, (page.width * 0.38) / shape)
    : Math.min(page.width * 0.84, (page.height * 0.36) / shape);
  const width = height * shape;
  return {
    near,
    page,
    shift,
    isTwo,
    lies: !isTwo,
    width,
    height,
    deep: width * depth,
    edge: width * 0.03,
    round: width * 0.07,
  };
}

/** Where everything is. `turn` is how far it has turned from its back to the side that opens. */
export type CaseState = {
  phase: 'opens' | 'open' | 'shuts' | 'turns' | 'rests';
  /** Since the phase began, in ms at the speed of the case. */
  time: number;
  turn: number;
  /** How far the lid is open, in degrees. */
  lid: number;
  /** How far the booklet has grown into the page. */
  grown: number;
  hop: number;
  knock: number;
  speed: { turn: number; lid: number; grown: number; knock: number };
  /** Where the lid and the page were when it began to shut. */
  from: { lid: number; grown: number };
  /** Counts what can be felt, and says what it was. */
  beat: number;
  felt: Felt;
};
export type Felt = 'none' | 'gives' | 'clicks' | 'lands' | 'opens' | 'shuts';

const calm = { turn: 0, lid: 0, grown: 0, knock: 0 };
/** Held up close, with its back to the player. */
export const shutCase: CaseState = {
  phase: 'rests',
  time: 0,
  turn: 0,
  lid: 0,
  grown: 0,
  hop: 0,
  knock: 0,
  speed: calm,
  from: { lid: 0, grown: 0 },
  beat: 0,
  felt: 'none',
};
export const startOpening = (now: CaseState): CaseState => ({ ...now, phase: 'opens', time: 0 });
/** From the page of the game. */
export const openCase: CaseState = { ...shutCase, phase: 'open', turn: 1, lid: 180, grown: 1 };
/** Starts to shut the box from wherever it is, also in the middle of opening. */
export const startClosing = (now: CaseState): CaseState => ({
  ...now,
  phase: 'shuts',
  time: 0,
  hop: 0,
  speed: { ...calm, turn: now.speed.turn },
  from: { lid: now.lid, grown: now.grown },
});

/** The player picked how fast it goes, and how long it waits before it clicks. Everything else is in its own ms. */
const pace = 1.35;
const givesAt = 165;
const clicksAt = givesAt + 300 / pace;
const swingsAt = clicksAt + 125;

const mix = (from: number, to: number, share: number) => {
  'worklet';
  return from + (to - from) * share;
};
const ease = (share: number) => {
  'worklet';
  const u = clamp(share, 0, 1);
  return u * u * (3 - 2 * u);
};

// Not inside the step: iOS closes the app over a function that is made in a worklet.
const feel = (now: CaseState, felt: Felt) => {
  'worklet';
  now.beat += 1;
  now.felt = felt;
};
const crossesTime = (before: CaseState, now: CaseState, at: number) => {
  'worklet';
  return before.time <= at && now.time > at;
};

/** When the page is in the booklet, and when the lid comes down and meets the other half. */
const shutsAt = (from: CaseState['from']) => {
  'worklet';
  const sinks = 140 * from.grown;
  const falls = 270 * Math.min(1, from.lid / 180) ** 0.6;
  return { sinks, falls, starts: sinks * 0.55, ends: sinks * 0.55 + falls };
};

/**
 * One short step, of `seconds` on a clock. Opening: it moves away and turns, something in it gives, and
 * after a pause it clicks, hops and swings open. Shutting: the page sinks into the booklet, the lid comes
 * down in one go and clicks as the halves meet, and its back comes up close again.
 */
export function stepCase(before: CaseState, seconds: number): CaseState {
  'worklet';
  if (before.phase === 'rests' || before.phase === 'open') return before;
  // This works like a small physics engine. Each part has a place and a speed, and every frame the speed
  // changes a little and moves the place. In `(goal - now) * a - b * speed`, `a` is how hard a spring pulls
  // and `b` how much it is slowed down.
  const dt = seconds / pace;
  const now = { ...before, speed: { ...before.speed }, time: before.time + dt * 1000 };
  const { speed, time } = now;
  speed.knock += (-now.knock * 1500 - 30 * speed.knock) * dt;
  now.knock += speed.knock * dt;

  // Opening: it turns to the front, the catch gives and clicks, and the lid swings over.
  if (now.phase === 'opens') {
    speed.turn += ((1 - now.turn) * 1150 - 64 * speed.turn) * dt;
    now.turn += speed.turn * dt;
    if (time < swingsAt) {
      if (crossesTime(before, now, givesAt)) {
        speed.knock = 30;
        feel(now, 'gives');
      }
      if (crossesTime(before, now, clicksAt)) feel(now, 'clicks');
      if (crossesTime(before, now, clicksAt + 80)) {
        speed.knock = -90;
        feel(now, 'lands');
      }
      // The small jump when the catch lets go, up and down again in 80 milliseconds.
      const hop = clamp((time - clicksAt) / 80, 0, 1);
      now.hop = 4 * hop * (1 - hop) * 11;
      const ajar = time > clicksAt + 80 ? 17 : time > clicksAt ? 6 : 0;
      now.lid += (ajar - now.lid) * (1 - Math.exp(-85 * dt));
      return now;
    }
    // Now the lid falls open, faster and faster, and bounces once when it lands flat.
    now.hop = 0;
    speed.lid += 14500 * dt;
    now.lid += speed.lid * dt;
    if (now.lid >= 180) {
      now.lid = 180;
      if (speed.lid > 500) {
        speed.knock = -speed.lid * 0.05;
        speed.lid = -330;
        feel(now, 'opens');
      } else speed.lid = 0;
    }
    // It grows to fill the page before the lid is quite open, so the two run into each other.
    if (now.lid > 128 || now.grown > 0.02) {
      speed.grown += ((1 - now.grown) * 950 - 56 * speed.grown) * dt;
      now.grown = Math.min(1, now.grown + speed.grown * dt);
    }
    if (now.grown > 0.99 && now.lid > 179)
      Object.assign(now, { phase: 'open', turn: 1, lid: 180, grown: 1, knock: 0, time: 0 });
    return now;
  }

  // Closing: it sinks back to its size, and the lid falls shut in the middle of that.
  if (now.phase === 'shuts') {
    const { from } = now;
    const { sinks, falls, starts, ends } = shutsAt(from);
    now.grown = from.grown * (1 - ease(time / Math.max(1, sinks)));
    // It still moves when the halves meet, so nothing seems to wait before the click.
    const down = clamp((time - starts) / Math.max(1, falls), 0, 1);
    now.lid = from.lid * (1 - down * down * (2.2 - 1.2 * down));
    if (time >= ends) {
      Object.assign(now, { phase: 'turns', time: 0, lid: 0, grown: 0 });
      speed.knock = -90;
      feel(now, 'shuts');
    }
    return now;
  }

  // The last part: shut, it turns back to how it stood on the shelf. It stops for sure after 0.9 seconds.
  speed.turn += (-now.turn * 1500 - 73 * speed.turn) * dt;
  now.turn += speed.turn * dt;
  if ((now.turn < 0.002 && Math.abs(speed.turn) < 0.1) || time > 900)
    Object.assign(now, { phase: 'rests', time: 0, turn: 0, lid: 0, hop: 0, knock: 0 });
  return now;
}

/** How long until it clicks open or shut, in ms on a clock, so its sound can start a little before. Null when no click comes. */
export function untilClick({ phase, time, from }: CaseState): number | null {
  'worklet';
  if (phase === 'opens') return (clicksAt - time) * pace;
  return phase === 'shuts' ? (shutsAt(from).ends - time) * pace : null;
}

export type Part = 'booklet' | 'lid' | 'spine';
/** The matrix of each part, and how it is turned, for the light on it. */
export type Placed = Record<Part, Matrix> & { yaw: number; pitch: number; roll: number; fold: number };

function scale(x: number, y: number, z: number): Matrix {
  'worklet';
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
}

/** Where the case and its halves are at one moment of the movement. */
export function placeCase(
  { near, page, shift, isTwo, lies, width, height, deep }: CaseShape,
  { turn, lid, grown, hop, knock }: CaseState,
): Placed {
  'worklet';
  const full = isTwo ? page.width / 2 : page.width;
  const goal = lies
    ? { x: page.height / width, y: full / height }
    : { x: full / (width + deep), y: page.height / height };
  const jolt = 1 + knock * 0.012;
  const sx = mix(mix(near.width / width, 1, turn), goal.x, grown) * jolt;
  const sy = mix(mix(near.height / height, 1, turn), goal.y, grown) * jolt;
  const sz = mix(mix(near.width / width, 1, turn), 0.02, grown);
  const open = lid / 180;
  const tilt = (1 - grown) * turn;
  // Turned a little from the start, so one sees how thick it is and where the halves meet.
  const yaw = 83 * (1 - open) * tilt;
  const pitch = lies ? 0 : 4 * tilt;
  const roll = lies ? -90 * clamp(turn, 0, 1) : 0;
  const middle = mix(width / 2 + (width / 2 + deep) * open * turn, isTwo ? width + deep : width / 2, grown);
  const far = mix(-deep * (1 - clamp(turn, 0, 1)), deep * 0.4, Math.max(grown, open));
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / eyeAt, 0, 0, 0, 1];
  const looks = times(move(shift.x * grown, shift.y * grown - hop, 0), eye);
  const held = times(times(turnX(pitch), turnZ(roll)), times(turnY(yaw), scale(sx, sy, sz)));
  const scene = times(times(looks, held), move(-middle, -height / 2, far));
  const fold = -90 + lid / 2;
  const spine = times(scene, times(move(width, 0, -deep), turnY(fold)));
  return {
    booklet: times(scene, move(0, 0, -deep)),
    spine,
    lid: times(spine, times(move(deep * 2, 0, 0), turnY(fold))),
    yaw,
    pitch,
    roll,
    fold,
  };
}

/** The outside of the lid: the back of the box, laid out as large as it is up close. */
export function backOfCase({ near, width, height }: CaseShape, { lid }: Placed): Matrix {
  'worklet';
  return times(
    lid,
    times(
      times(move(width, 0, 0), turnY(180)),
      times(move(width / 2, height / 2, 0), scale(width / near.width, height / near.height, 1)),
    ),
  );
}

/** How far the booklet is above the back of its half. The edge of that half is at `deep`. */
const heightOf = (deep: number, grown: number) => {
  'worklet';
  return mix(deep * 0.6, deep + 6, Math.min(1, grown * 4));
};

/** One side of the page, laid out as large as it is at the end. The first one is the booklet. */
export function sheetOf(shape: CaseShape, placed: Placed, { grown }: CaseState, isSecond: boolean) {
  'worklet';
  const { page, isTwo, lies, width, height, deep } = shape;
  const full = isTwo ? page.width / 2 : page.width;
  const inX = mix(width * 0.075, isSecond ? -deep : 0, grown);
  const inY = mix(height * 0.05, 0, grown);
  const wide = mix(width * 0.85, width + (isTwo ? deep : 0), grown);
  const tall = height - 2 * inY;
  const up = heightOf(deep, grown);
  const at = move(inX + wide / 2, inY + tall / 2, up);
  // Printed so that it reads right in a case that lies down.
  const laid = lies
    ? times(times(at, turnZ(90)), scale(tall / full, wide / page.height, 1))
    : times(at, scale(wide / full, tall / page.height, 1));
  return times(isSecond ? placed.lid : placed.booklet, laid);
}

/** How much taller the booklet has to be drawn, so its pictures keep their shape on it. */
export function bookletStretch({ page, isTwo, lies, width, height }: CaseShape, grown: number) {
  'worklet';
  const full = isTwo ? page.width / 2 : page.width;
  const [across, down] = lies ? [height * 0.9, width * 0.85] : [width * 0.85, height * 0.9];
  return mix(across / full / (down / page.height), 1, grown);
}

export type Look = 'wall' | 'lipAcross' | 'lipDown' | 'floor' | 'rim' | 'notch' | 'spine' | 'clips' | 'thing';
export type Piece = Size & {
  key: string;
  part: Part;
  look: Look;
  /** From the middle of the piece to the part it is on. */
  place: Matrix;
  /** Which way it looks, for the light on it. Left out for what has its own colors. */
  facing?: readonly [number, number, number];
  /** -1 for a piece that is seen from behind. */
  way: 1 | -1;
};

/** Everything the case is made of, from the back to the front. */
export function piecesOf({ width: w, height: h, deep, edge: e, round: r, lies }: CaseShape): Piece[] {
  /** The pieces one half of the case is made of. */
  const half = (part: 'booklet' | 'lid'): Piece[] => {
    // The booklet's half opens on its left, and the lid on its right.
    const opens = part === 'lid' ? 1 : -1;
    // A little more than its half, so no light comes through where the two meet.
    const lip = part === 'booklet' ? deep + 1 : deep;
    const add = (
      key: string,
      look: Look,
      width: number,
      height: number,
      at: Matrix,
      facing?: Piece['facing'],
    ): Piece => ({
      key: `${part}/${key}`,
      part,
      look,
      width,
      height,
      place: times(at, move(width / 2, height / 2, 0)),
      facing,
      way: facing && at[8] * facing[0] + at[9] * facing[1] + at[10] * facing[2] < 0 ? -1 : 1,
    });
    const across = (key: string, look: Look, x: number, y: number, long: number, way: number) =>
      add(key, look, long, look === 'wall' ? deep : lip, times(move(x, y, 0), turnX(90)), [0, way, 0]);
    const down = (key: string, look: Look, x: number, y: number, long: number, way: number) =>
      add(key, look, look === 'wall' ? deep : lip, long, times(move(x, y, 0), turnY(-90)), [way, 0, 0]);
    const flat = (
      key: string,
      look: Look,
      width: number,
      height: number,
      x: number,
      y: number,
      z: number,
      facing?: Piece['facing'],
    ) => add(key, look, width, height, move(x, y, z), facing);
    const [left, right] = opens < 0 ? [r, 0] : [0, r];
    // The two corners on the side that opens are round, in three flat pieces each.
    const corners = [0, 1].flatMap((low) =>
      [0, 1, 2].map((step) => {
        const at = (angle: number) => {
          const x = r - r * Math.sin(angle);
          const y = r - r * Math.cos(angle);
          return { x: opens < 0 ? x : w - x, y: low ? h - y : y };
        };
        const [one, two] = [at((step * Math.PI) / 6), at(((step + 1) * Math.PI) / 6)];
        const middle = ((step + 0.5) * Math.PI) / 6;
        const turned = (Math.atan2(two.y - one.y, two.x - one.x) * 180) / Math.PI;
        return add(
          `corner/${low}/${step}`,
          'lipAcross',
          Math.hypot(two.x - one.x, two.y - one.y) + 1,
          lip,
          times(times(move(one.x, one.y, 0), turnZ(turned)), turnX(90)),
          [opens * Math.sin(middle), (low ? 1 : -1) * Math.cos(middle), 0],
        );
      }),
    );
    const size = Math.min(w * 0.8, h * 0.62);
    return [
      flat('floor', 'floor', w - 2 * e, h - 2 * e, e, e, deep * 0.12, [0, 0, 1]),
      across('in/top', 'wall', e, e, w - 2 * e, 1),
      across('in/bottom', 'wall', e, h - e, w - 2 * e, -1),
      down('in/left', 'wall', e, e, h - 2 * e, 1),
      down('in/right', 'wall', w - e, e, h - 2 * e, -1),
      ...(part === 'lid'
        ? [
            {
              ...flat('thing', 'thing', size, size, (w - size) / 2, (h - size) / 2, deep * 0.42),
              ...(lies && { place: times(move(w / 2, h / 2, deep * 0.42), turnZ(90)) }),
            },
          ]
        : []),
      flat('rim', 'rim', w, h, 0, 0, deep),
      across('top', 'lipAcross', left, 0, w - left - right, -1),
      across('bottom', 'lipAcross', left, h, w - left - right, 1),
      down('open', 'lipDown', opens < 0 ? 0 : w, r, h - 2 * r, opens),
      ...corners,
      // Half of the notch for a thumb is in each half, so it is whole when the box is shut.
      add(
        'notch',
        'notch',
        deep * 0.5,
        h * 0.15,
        times(move((opens < 0 ? 0 : w) + opens, h * 0.425, deep * 0.5), turnY(-90)),
        [opens, 0, 0],
      ),
    ];
  };
  const spine: Piece = {
    key: 'spine',
    part: 'spine',
    look: 'spine',
    width: deep * 2,
    height: h,
    place: move(deep, h / 2, 0),
    facing: [0, 0, 1],
    way: 1,
  };
  return [spine, ...half('booklet'), ...half('lid')];
}

const inner: readonly Look[] = ['floor', 'wall', 'thing', 'rim'];

/**
 * The pieces around the booklet, in the order they are drawn: `under` it, then the edge of its half once
 * more `over` it, and the lid after both. Drawn last, the booklet showed through the side that opens.
 */
export function aroundBooklet(pieces: readonly Piece[]) {
  const mine = pieces.filter(({ part }) => part !== 'lid');
  return {
    under: mine,
    over: mine.filter(({ part, look }) => part === 'booklet' && (look === 'rim' || !inner.includes(look))),
    lid: pieces.filter(({ part }) => part === 'lid'),
  };
}

/** Once the booklet is above the edge of its half, nothing of that edge is over it. */
export function hasRisen({ deep }: Pick<CaseShape, 'deep'>, { grown }: Pick<CaseState, 'grown'>): boolean {
  'worklet';
  return heightOf(deep, grown) > deep;
}

/** Nothing inside a shut case can be seen, from any side. */
export function isInSight(look: Look | 'sheet', { lid }: Pick<CaseState, 'lid'>): boolean {
  'worklet';
  return lid > 0.5 || !(look === 'sheet' || inner.includes(look));
}

/**
 * The same picture with everything at one depth. iOS puts what is nearer on top, whatever comes first, and
 * the pieces of a case touch each other. Their order is right already.
 */
export function atOneDepth(m: Matrix): Matrix {
  'worklet';
  return [m[0], m[1], 0, m[3], m[4], m[5], 0, m[7], 0, 0, 1, 0, m[12], m[13], 0, m[15]];
}

/** Above 0 when the front of a flat piece is in sight, and below 0 when its other side is. */
export function facesPlayer(m: Matrix): number {
  'worklet';
  // Two edges of a small square on it, as they are on the screen. They go around clockwise when it faces us.
  const far = m[15];
  const [x, y] = [m[12] / far, m[13] / far];
  const one = [(m[0] + m[12]) / (m[3] + far) - x, (m[1] + m[13]) / (m[3] + far) - y];
  const two = [(m[4] + m[12]) / (m[7] + far) - x, (m[5] + m[13]) / (m[7] + far) - y];
  return one[0] * two[1] - one[1] * two[0];
}

/** Light comes from the left, above and in front, so a wall gets lighter and darker as it turns. From 0 to 1. */
export function lightOn(
  [x, y, z]: readonly [number, number, number],
  part: Part,
  { yaw, pitch, roll, fold }: Placed,
) {
  'worklet';
  const rad = Math.PI / 180;
  const turned = (yaw + (part === 'booklet' ? 0 : part === 'spine' ? fold : 2 * fold)) * rad;
  const [x1, z1] = [x * Math.cos(turned) + z * Math.sin(turned), z * Math.cos(turned) - x * Math.sin(turned)];
  const [x2, y2] = [
    x1 * Math.cos(roll * rad) - y * Math.sin(roll * rad),
    x1 * Math.sin(roll * rad) + y * Math.cos(roll * rad),
  ];
  const [y3, z3] = [
    y2 * Math.cos(pitch * rad) - z1 * Math.sin(pitch * rad),
    y2 * Math.sin(pitch * rad) + z1 * Math.cos(pitch * rad),
  ];
  return clamp(-0.55 * x2 - 0.42 * y3 + 0.72 * z3, -0.35, 1);
}

/** The color of a case, as red, green and blue. */
export type Tint = readonly [number, number, number];

/** A case in that light: dark plastic, or in its own color. */
export function plastic(light: number, tint?: Tint | null): string {
  'worklet';
  const shade = tint ? 0.62 + light * 0.42 : (0.11 + light * 0.15) * 255;
  const [red, green, blue] = tint ?? [0.944, 0.92, 1.08];
  return `rgb(${Math.round(Math.min(255, shade * red))}, ${Math.round(Math.min(255, shade * green))}, ${Math.round(Math.min(255, shade * blue))})`;
}

/** How dusty a box is, from 0 to 1: hardly for one played yesterday, and all of it after four months. */
export const dustAfter = (days: number | null) => (days === null ? 0.75 : clamp(days / 120, 0.04, 1));

export type Speck = {
  x: number;
  y: number;
  toX: number;
  toY: number;
  size: number;
  shade: 0 | 1 | 2;
  wait: number;
  lasts: number;
};
/** Dust comes out of the seam as it clicks open, most of it at the notch. The same each time. */
export function dustOf(much: number, { height, lies }: Pick<CaseShape, 'height' | 'lies'>): Speck[] {
  const any = (at: number) => {
    const value = Math.sin(at * 127.1 + 11) * 43758.5;
    return value - Math.floor(value);
  };
  return Array.from({ length: Math.round(4 + 22 * much) }, (_, at) => {
    const along = (any(at) - 0.5) * (at % 3 ? 0.3 : 0.94) * height;
    const out = (at % 2 ? 1 : -1) * (12 + any(at + 90) * (26 + 46 * much));
    const beside = along * 1.25 + (any(at + 20) - 0.5) * 30;
    const [x, y, toX, toY] = lies ? [along, 0, beside, out] : [0, along, out, beside];
    return {
      x,
      y,
      toX,
      toY,
      size: Math.round((3 + any(at + 50) * (4 + 9 * much)) / 2) * 2,
      shade: (at % 3) as Speck['shade'],
      wait: any(at + 3) * 30,
      lasts: 330 + any(at + 7) * 170,
    };
  });
}
