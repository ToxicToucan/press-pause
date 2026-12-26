import { gridOf, type Grid } from './drawing';
import type { Spot } from './map';
import type { Size } from './picture';

/** Which squares of a map the player has explored. `open` has a 1 for each of those, row by row. */
export type Fog = Grid & { open: string };

export function fullFog(size: Size): Fog {
  return covered(gridOf(size));
}

export const covered = ({ across, down }: Grid): Fog => ({ across, down, open: '0'.repeat(across * down) });

export function readFog(saved: string | null): Fog | null {
  if (!saved) return null;
  const [, across, down, open] = /^(\d+)x(\d+):([01]+)$/.exec(saved) ?? [];
  const fog = { across: Number(across), down: Number(down), open: open ?? '' };
  if (fog.open && fog.open.length === fog.across * fog.down) return fog;
  // It hides things, so one that can't be read covers everything instead of nothing.
  return { across: 1, down: 1, open: '0' };
}

export const writeFog = ({ across, down, open }: Fog) => `${across}x${down}:${open}`;

/** How much a finger rubs away, in squares from its middle. */
const rub = 2.2;

/** Opens or covers what is around a spot. */
export function rubFog(fog: Fog, { x, y }: Spot, to: 'open' | 'covered'): Fog {
  const [middleX, middleY] = [x * fog.across, y * fog.down];
  const next = [...fog.open];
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
  return isChanged ? { ...fog, open: next.join('') } : fog;
}

/** Everything on the way, so a quick finger leaves no gaps. */
export function rubAlong(fog: Fog, from: Spot, to: Spot, mark: 'open' | 'covered'): Fog {
  const far = Math.max(Math.abs(to.x - from.x) * fog.across, Math.abs(to.y - from.y) * fog.down);
  const steps = Math.max(1, Math.ceil(far));
  let next = fog;
  for (let i = 1; i <= steps; i++) {
    const part = i / steps;
    next = rubFog(next, { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }, mark);
  }
  return next;
}

/** Whether a spot has been explored. Without fog all of it has. */
export function isExplored(fog: Fog | null, { x, y }: Spot): boolean {
  if (!fog) return true;
  const col = Math.min(fog.across - 1, Math.floor(x * fog.across));
  const row = Math.min(fog.down - 1, Math.floor(y * fog.down));
  return fog.open[row * fog.across + col] === '1';
}

/** What is covered as an SVG path, in squares. `light` is every other square of it, for a pattern. */
export function fogShape({ across, down, open }: Fog): { dark: string; light: string } {
  let dark = '';
  let light = '';
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; ) {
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
