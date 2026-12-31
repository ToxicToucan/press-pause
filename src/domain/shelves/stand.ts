/**
 * The place of the game that is played: its box on a wooden stand, the console beside it, and an old computer monitor
 * that is plugged in to it. All of it is measured in dots, so everything keeps its size next to everything else.
 */
import { clamp } from '@/domain/basics/clamp';
import { pathsOf, type Dots } from '@/domain/basics/pixels';

import type { ConsoleArt } from './console-art';

/** In dots. An everyday case is 45 wide. */
export const riser = 13;
export const standTop = 3;
export const monitor = { wide: 48, high: 49, glass: { x: 7, y: 11, w: 34, h: 22 } } as const;
const widestConsole = 64;
const gaps = { console: 4, monitor: 7 } as const;
const caseDots = 45;

export type StandLayout = {
  width: number;
  height: number;
  /** How large one dot is. */
  dot: number;
  /** How wide an everyday case is here. */
  caseWidth: number;
  /** The middle of the box, from the left, and how high its lower edge is over the board. */
  boxX: number;
  boxUp: number;
  standWidth: number;
  consoleX: number;
  consoleWidth: number;
  consoleHeight: number;
  monitorX: number;
};

/**
 * `width` is that of an everyday case and `room` what there is for all of it. Dots are whole pixels of the screen, so
 * edges stay sharp. The monitor never moves when another console comes.
 */
export function layStand(width: number, art: ConsoleArt | null, pixel: number, room = Infinity): StandLayout {
  const standWidth = Math.round(width * 1.16);
  const across = gaps.console + widestConsole + gaps.monitor + monitor.wide;
  const most = Math.max(pixel, Math.min(width / caseDots, (room - standWidth) / across));
  const dot = Math.max(1, Math.floor(most / pixel + 0.001)) * pixel;
  const consoleDots = art?.picture[0].length ?? 0;
  const from = standWidth + gaps.console * dot;
  return {
    width: standWidth + across * dot,
    height: Math.round(Math.max((riser + 1) * dot + width * 1.5, (widestConsole - 6) * dot)),
    dot,
    caseWidth: width,
    boxX: standWidth / 2,
    boxUp: (riser + 1) * dot,
    standWidth,
    consoleX: from + Math.floor((widestConsole - consoleDots) / 2) * dot,
    consoleWidth: consoleDots * dot,
    consoleHeight: (art?.picture.length ?? 0) * dot,
    monitorX: from + (widestConsole + gaps.monitor) * dot,
  };
}

/** How large the disc or cartridge is next to a console, and how much of it stays in sight once it is in. */
export function pieceOf({ game, goes, sticks, shown }: ConsoleArt, dot: number, caseWidth: number) {
  const isDisc = game.what === 'disc';
  const shape = isDisc ? 1 : game.height / game.width;
  const width = isDisc
    ? (caseWidth * 0.74 * game.width) / 118
    : Math.min(goes.w * dot * 0.94, (caseWidth * 0.72) / Math.max(1, shape)) *
      clamp(game.width / 57, 0.62, 1);
  const height = width * shape;
  return { isDisc, width, height, stick: goes.how === 'slot' && !shown ? Math.min(height, sticks * dot) : 0 };
}

const jacks = [
  { x: 7, color: '#e2bd3a' },
  { x: 12, color: '#ece9f2' },
  { x: 17, color: '#cc3f3a' },
] as const;
const plug = '#171412';
/** How high the jacks are over the board. */
const jackUp = 6;

/** Three wires from behind the console, over the board and up into the front of the monitor. */
export function wirePaths({ dot, consoleX, consoleWidth, monitorX }: StandLayout) {
  const from = Math.round((consoleX + consoleWidth) / dot) - 3;
  const left = Math.round(monitorX / dot) - from;
  const [wide, high] = [left + 20, 14];
  const dots: Dots = Array.from({ length: high }, () => Array.from({ length: wide }, () => null));
  const put = (x: number, up: number, color: string) => {
    const row = dots[high - 1 - up];
    if (row && x >= 0 && x < wide) row[x] = color;
  };
  jacks.forEach(({ x, color }, at) => {
    const end = left + x;
    const floor = 2 - at;
    const points = [
      [0, 7 - at],
      [end * 0.25, 4 - at],
      [Math.max(1, end * 0.45), floor],
      [end - 3, floor],
      [end, floor + 1],
      [end, jackUp],
    ];
    points.slice(1).forEach(([toX, toUp], index) => {
      const [fromX, fromUp] = points[index];
      const steps = Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toUp - fromUp)) * 2) || 1;
      for (let step = 0; step <= steps; step++)
        put(
          Math.round(fromX + ((toX - fromX) * step) / steps),
          Math.round(fromUp + ((toUp - fromUp) * step) / steps),
          color,
        );
    });
    for (let dx = -1; dx <= 1; dx++)
      for (let up = -1; up <= 1; up++)
        put(end + dx, jackUp + up, dx === 1 || (up === -1 && dx !== 0) ? plug : color);
  });
  return { x: from * dot, wide, high, paths: pathsOf(dots) };
}

const monitorPaths = new Map<boolean, ReturnType<typeof pathsOf>>();
/** A beige box with a dark frame around the glass, and jacks, knobs and a button in the strip under it. */
export function monitorOf(isOn: boolean) {
  const known = monitorPaths.get(isOn);
  if (known) return known;
  const dots: Dots = Array.from({ length: monitor.high }, () =>
    Array.from({ length: monitor.wide }, () => null),
  );
  // Everything is painted as rectangles over each other, the way one paints: large ones first, small ones
  // on top.
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    for (let row = y; row < y + h; row++) dots[row].fill(color, x, x + w);
  };
  const [line, lit, beige, shade, deep, dark, black] = [
    '#2a251f',
    '#e9dfc4',
    '#d3c6a5',
    '#b0a282',
    '#8f8367',
    '#3b352f',
    plug,
  ];
  // Its top, seen a little from above.
  box(line, 3, 0, 42, 1);
  for (let row = 1; row < 5; row++) {
    const inset = Math.max(1, 3 - row);
    box(line, inset - 1, row, monitor.wide - inset * 2 + 2, 1);
    box('#ded2b3', inset, row, monitor.wide - inset * 2, 1);
  }
  box(deep, 10, 2, 28, 1);
  // From here on it is the front, which begins four dots further down.
  const front = (color: string, x: number, y: number, w: number, h: number) => box(color, x, y + 4, w, h);
  // The case: a dark line around it, then light on the top and left and shade on the bottom and right.
  front(line, 1, 0, 46, 43);
  front(line, 0, 1, 48, 41);
  front(beige, 1, 1, 46, 41);
  front(lit, 2, 1, 44, 1);
  front(lit, 1, 2, 1, 39);
  front(shade, 46, 2, 1, 39);
  front(shade, 2, 41, 44, 1);
  // The frame of the glass and the glass itself. Its corners are left out, so it looks round.
  front(line, 4, 3, 40, 30);
  front(line, 3, 4, 42, 28);
  front(dark, 4, 4, 40, 28);
  front('#544c43', 5, 4, 38, 1);
  front('#4a433b', 4, 5, 1, 26);
  front('#29241f', 5, 31, 38, 1);
  front(black, 7, 6, 34, 24);
  front(black, 6, 7, 36, 22);
  // The strip below, with the plugs, three knobs, the power button and its lamp.
  front(shade, 3, 34, 42, 1);
  front(deep, 3, 35, 42, 1);
  front(dark, 4, 36, 17, 5);
  for (const { x } of jacks) front('#8d8a96', x - 1, 37, 3, 3);
  for (const x of [24, 28, 32]) {
    front(line, x, 37, 3, 3);
    front(dark, x, 37, 2, 2);
    front(lit, x, 37, 1, 1);
  }
  front(line, 37, 36, 6, 5);
  front(isOn ? shade : lit, 38, 37, 4, 3);
  front(isOn ? '#7ae08d' : '#6b2a24', 35, 38, 1, 1);
  // The feet.
  front(line, 5, 43, 7, 2);
  front(line, 36, 43, 7, 2);
  const paths = pathsOf(dots);
  monitorPaths.set(isOn, paths);
  return paths;
}
