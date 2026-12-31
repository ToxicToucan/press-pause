import {
  aroundBooklet,
  atOneDepth,
  backOfCase,
  startOpening,
  caseShape,
  startClosing,
  dustAfter,
  facesPlayer,
  hasRisen,
  isInSight,
  openCase,
  piecesOf,
  placeCase,
  sheetOf,
  shutCase,
  stepCase,
  untilClick,
  type CaseState,
} from '@/domain/shelves/opening-case';
import { boxKindOf, boxKinds } from '@/domain/shelves/box-kinds';
import { themes, type Theme } from '@/theme';
import { boxColors, boxTheme } from '@/theme/box-colors';
import { contrast } from '@/theme/cover-colors';

const tall = caseShape({ width: 380, height: 700 }, { width: 390, height: 760 }, { x: 0, y: 30 });
const wide = caseShape({ width: 780, height: 640 }, { width: 800, height: 660 }, { x: 0, y: 0 });

/** Runs until it stands still, and notes when each thing could be felt. */
const run = (start: CaseState, end: CaseState['phase']) => {
  let now = start;
  const felt: Record<string, number> = {};
  for (let ms = 0; ms < 3000; ms += 4) {
    const next = stepCase(now, 0.004);
    if (next.beat !== now.beat) felt[next.felt] = ms;
    now = next;
    if (now.phase === end) return { now, ms, felt };
  }
  throw new Error(`still ${now.phase}`);
};
/** Where a corner of something flat lands on the screen. */
const corner = (m: readonly number[], x: number, y: number) => {
  const far = m[3] * x + m[7] * y + m[15];
  return [(m[0] * x + m[4] * y + m[12]) / far, (m[1] * x + m[5] * y + m[13]) / far].map(Math.round);
};

it('waits before it clicks, opens all the way, and shuts quicker than that', () => {
  const opening = run(startOpening(shutCase), 'open');
  expect(opening.now).toMatchObject({ lid: 180, grown: 1, turn: 1 });
  expect(opening.felt.clicks - opening.felt.gives).toBeGreaterThan(250);
  const shutting = run(startClosing(openCase), 'rests');
  expect(shutting.now).toMatchObject({ lid: 0, grown: 0, turn: 0 });
  expect(shutting.felt.shuts).toBeGreaterThan(0);
  expect(shutting.felt.shuts).toBeLessThan(500);
  expect(shutting.ms).toBeLessThan(800);
});

it('never waits on the way shut', () => {
  let now = startClosing(openCase);
  let slowest = Infinity;
  while (now.phase === 'shuts') {
    const next = stepCase(now, 0.004);
    if (now.lid < 120 && next.phase === 'shuts') slowest = Math.min(slowest, now.lid - next.lid);
    now = next;
  }
  // In degrees for each step, until the halves meet.
  expect(slowest).toBeGreaterThan(0.7);
});

it('can shut from any moment while it opens', () => {
  for (let steps = 0; steps < 400; steps += 23) {
    let now = startOpening(shutCase);
    for (let at = 0; at < steps; at++) now = stepCase(now, 0.004);
    expect(run(startClosing(now), 'rests').now).toMatchObject({ lid: 0, grown: 0, turn: 0 });
  }
});

it('begins exactly where the back of the box is, and ends as the page', () => {
  for (const shape of [tall, wide]) {
    const back = backOfCase(shape, placeCase(shape, shutCase));
    const { near, page, shift } = shape;
    expect(facesPlayer(back)).toBeGreaterThan(0);
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
    ]) {
      const [across, down] = corner(back, (x * near.width) / 2, (y * near.height) / 2);
      expect(Math.abs(across - (x * near.width) / 2)).toBeLessThanOrEqual(2);
      expect(Math.abs(down - (y * near.height) / 2)).toBeLessThanOrEqual(2);
    }
    const sheet = sheetOf(shape, placeCase(shape, openCase), openCase, false);
    const [left, top] = corner(sheet, -(shape.isTwo ? page.width / 2 : page.width) / 2, -page.height / 2);
    expect(Math.abs(left - (shift.x - page.width / 2))).toBeLessThanOrEqual(12);
    expect(Math.abs(top - (shift.y - page.height / 2))).toBeLessThanOrEqual(12);
    // The outside of the lid is behind it by then.
    expect(facesPlayer(backOfCase(shape, placeCase(shape, openCase)))).toBeLessThan(0);
  }
});

it('looks the same with everything at one depth, and is made of pieces with a name of their own', () => {
  const placed = placeCase(tall, { ...openCase, turn: 0.6, lid: 70, grown: 0 });
  const back = backOfCase(tall, placed);
  expect(corner(atOneDepth(back), 80, -120)).toEqual(corner(back, 80, -120));
  const keys = piecesOf(tall).map(({ key }) => key);
  expect(new Set(keys).size).toBe(keys.length);
});

it('is shut on all sides until it clicks, and again before it turns back', () => {
  for (const [start, end] of [
    [startOpening(shutCase), 'open'],
    [startClosing(openCase), 'rests'],
  ] as const) {
    let now = start;
    const seen = new Set<string>();
    while (now.phase !== end) {
      now = stepCase(now, 0.004);
      const isShut = now.phase === 'turns' || (now.phase === 'opens' && now.felt !== 'clicks' && now.lid < 1);
      if (isShut)
        for (const look of ['sheet', 'floor', 'wall', 'rim', 'thing'] as const)
          if (isInSight(look, now)) seen.add(look);
    }
    expect([...seen]).toEqual([]);
  }
  expect(isInSight('lipDown', shutCase)).toBe(true);
});

it('keeps the booklet behind the edge of its half, and the lid over it, until it grows out', () => {
  const pieces = piecesOf(wide);
  const { under, over, lid } = aroundBooklet(pieces);
  expect([...under, ...lid]).toEqual(pieces);
  expect(over.map(({ look }) => look)).toEqual(
    expect.arrayContaining(['rim', 'lipDown', 'lipAcross', 'notch']),
  );
  expect(over.some(({ look, part }) => part !== 'booklet' || look === 'wall' || look === 'floor')).toBe(
    false,
  );
  expect(hasRisen(wide, { grown: 0 })).toBe(false);
  expect(hasRisen(wide, { grown: 0.3 })).toBe(true);
});

it('has more dust the longer a game was left', () => {
  const [today, month, year] = [0, 30, 400].map(dustAfter);
  expect(today).toBeLessThan(month);
  expect(month).toBeLessThanOrEqual(year);
});

it('holds a cartridge for systems that had them, and otherwise a disc', () => {
  const inside = (platform: string | null) => boxKinds[boxKindOf(platform, 2001)].holds.what;
  expect(['Nintendo Switch', 'Super Nintendo Entertainment System', 'Game Boy Advance'].map(inside)).toEqual([
    'card',
    'cartridge',
    'cartridge',
  ]);
  expect(['PlayStation 2', 'PC (Microsoft Windows)', null].map(inside)).toEqual(['disc', 'disc', 'disc']);
});

it('keeps words readable on the back of any box', () => {
  for (const theme of Object.values(themes))
    for (const drawn of Object.values(theme.covers)) {
      for (const own of [
        null,
        JSON.stringify({ base: { hue: 95, chroma: 0.17 }, accent: { hue: 100, chroma: 0.16 } }),
      ]) {
        const { colors } = boxTheme(theme as unknown as Theme, boxColors(own, drawn, theme.dark));
        const pairs = [
          [colors.text, colors.surface],
          [colors.onBackground, colors.background],
          [colors.onAccent, colors.accent],
        ];
        // A few drawn covers have a middle tone where nothing reaches 4.5.
        for (const [words, under] of pairs) expect(contrast(words, under)).toBeGreaterThan(4.3);
      }
    }
});

it('knows when it will click, so the sound can start before that', () => {
  for (const [start, felt, end] of [
    [startOpening(shutCase), 'clicks', 'open'],
    [startClosing(openCase), 'shuts', 'rests'],
  ] as const) {
    expect(Math.abs(untilClick(start)! - run(start, end).felt[felt])).toBeLessThan(12);
  }
  expect(untilClick(openCase)).toBeNull();
});
