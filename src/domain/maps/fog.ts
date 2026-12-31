/** The fog over what isn't explored yet. */

import type { Size } from '@/domain/pictures/picture';

import { gridOf, type Grid } from './drawing';
import type { Spot } from './map';

/**
 * Which squares of a map the player has explored. `open` has a 1 for each of those, row by row. That is
 * floor 1, and `more` has the others by their number. One that isn't in it is all covered.
 */
export type Fog = Grid & { open: string; more?: Record<number, string> };

export const bitsOn = ({ across, down, open, more }: Fog, floor = 1) =>
  floor === 1 ? open : (more?.[floor] ?? '0'.repeat(across * down));

export function fullFog(size: Size): Fog {
  return covered(gridOf(size));
}

export const covered = ({ across, down }: Grid): Fog => ({ across, down, open: '0'.repeat(across * down) });

/**
 * Reads the fog as it is kept: the squares across and down, then a 0 or 1 for every square, where 1 is
 * open. The other floors follow after a line.
 */
export function readFog(saved: string | null): Fog | null {
  if (!saved) return null;
  const [first, ...others] = saved.split('|');
  const [, across, down, open] = /^(\d+)x(\d+):([01]+)$/.exec(first) ?? [];
  const fog: Fog = { across: Number(across), down: Number(down), open: open ?? '' };
  for (const other of others) {
    const [, floor, bits] = /^(-?\d+):([01]+)$/.exec(other) ?? [];
    // Without it that floor is covered, which gives nothing away.
    if (bits?.length === fog.open.length) fog.more = { ...fog.more, [Number(floor)]: bits };
  }
  if (fog.open && fog.open.length === fog.across * fog.down) return fog;
  // It hides things, so one that can't be read covers everything instead of nothing.
  return { across: 1, down: 1, open: '0' };
}

/** "24x32:0011...", and "|2:0011..." after it for each other floor. */
export const writeFog = ({ across, down, open, more = {} }: Fog) =>
  [`${across}x${down}:${open}`, ...Object.entries(more).map(([floor, bits]) => `${floor}:${bits}`)].join('|');

/** How much a finger rubs away, in squares from its middle. */
const rub = 2.2;

/** Opens or covers what is around a spot. */
export function rubFog(fog: Fog, { x, y, floor = 1 }: Spot, to: 'open' | 'covered'): Fog {
  const [middleX, middleY] = [x * fog.across, y * fog.down];
  const next = [...bitsOn(fog, floor)];
  const mark = to === 'open' ? '1' : '0';
  let isChanged = false;
  for (let row = Math.max(0, Math.floor(middleY - rub)); row < Math.min(fog.down, middleY + rub); row++) {
    for (let col = Math.max(0, Math.floor(middleX - rub)); col < Math.min(fog.across, middleX + rub); col++) {
      const at = row * fog.across + col;
      const isNear = Math.hypot(col + 0.5 - middleX, row + 0.5 - middleY) <= rub;
      if (!isNear || next[at] === mark) continue;
      next[at] = mark;
      isChanged = true;
    }
  }
  if (!isChanged) return fog;
  const bits = next.join('');
  return floor === 1 ? { ...fog, open: bits } : { ...fog, more: { ...fog.more, [floor]: bits } };
}

/** Everything on the way, so a quick finger leaves no gaps. */
export function rubAlong(fog: Fog, from: Spot, to: Spot, mark: 'open' | 'covered'): Fog {
  const far = Math.max(Math.abs(to.x - from.x) * fog.across, Math.abs(to.y - from.y) * fog.down);
  const steps = Math.max(1, Math.ceil(far));
  let next = fog;
  for (let i = 1; i <= steps; i++) {
    const part = i / steps;
    next = rubFog(
      next,
      { ...to, x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part },
      mark,
    );
  }
  return next;
}

/** Whether a spot has been explored. Without fog all of it has. */
export function isExplored(fog: Fog | null, { x, y, floor = 1 }: Spot): boolean {
  if (!fog) return true;
  const bits = floor === 1 ? fog.open : fog.more?.[floor];
  if (!bits) return false;
  const col = Math.min(fog.across - 1, Math.floor(x * fog.across));
  const row = Math.min(fog.down - 1, Math.floor(y * fog.down));
  return bits[row * fog.across + col] === '1';
}

/** What is covered on floor 1 as an SVG path, in squares. `light` is every other square of it, for a pattern. */
export function fogShape({ across, down, open }: Fog): { dark: string; light: string } {
  let dark = '';
  let light = '';
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across;) {
      const start = x;
      while (x < across && open[y * across + x] !== '1') {
        if ((x + y) % 2 === 0) light += `M${x} ${y}h1v1h-1z`;
        x++;
      }
      // A little lower than its square, so no line of the map shows between two rows.
      if (x > start) dark += `M${start} ${y}h${x - start}v1.05h-${x - start}z`;
      else x++;
    }
  }
  return { dark, light };
}
