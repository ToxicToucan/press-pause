/** Lines drawn by hand, as numbers in pairs: x, y, x, y. Maps and drawings both use this. */

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** How far a spot is from one straight piece. */
function offPiece(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const [right, below] = [bx - ax, by - ay];
  const long = right * right + below * below;
  const along = long === 0 ? 0 : clamp(((x - ax) * right + (y - ay) * below) / long);
  return Math.hypot(x - ax - along * right, y - ay - along * below);
}

/** Whether a line comes this close to a spot. */
export function isNearLine(points: readonly number[], x: number, y: number, reach: number): boolean {
  for (let i = 0; i < points.length; i += 2) {
    const [ax, ay] = [points[i], points[i + 1]];
    if (offPiece(x, y, ax, ay, points[i + 2] ?? ax, points[i + 3] ?? ay) <= reach) return true;
  }
  return false;
}

/**
 * What is left of a line around a spot: nothing, one piece or more. `step` is how finely a long
 * straight side is cut.
 */
export function cutLine(
  points: readonly number[],
  x: number,
  y: number,
  reach: number,
  step: number,
): number[][] {
  const pieces: number[][] = [[]];
  const add = (px: number, py: number) => {
    if (Math.hypot(px - x, py - y) > reach) pieces.at(-1)!.push(px, py);
    else if (pieces.at(-1)!.length > 0) pieces.push([]);
  };
  for (let i = 0; i < points.length; i += 2) {
    const [px, py] = [points[i], points[i + 1]];
    if (i > 0) {
      const [ax, ay] = [points[i - 2], points[i - 1]];
      const count = Math.ceil(Math.hypot(px - ax, py - ay) / step);
      // Only a long side needs points in between, and only near the spot.
      if (count > 1 && offPiece(x, y, ax, ay, px, py) <= reach) {
        for (let n = 1; n < count; n++) add(ax + ((px - ax) * n) / count, ay + ((py - ay) * n) / count);
      }
    }
    add(px, py);
  }
  // A single point that is left over would show as a dot nobody drew.
  return pieces.filter((piece) => piece.length > 2);
}

/** The line as an SVG path, with its corners rounded off. */
export function smoothPath(points: readonly number[]): string {
  const say = (...numbers: number[]) => numbers.map((number) => Number(number.toFixed(2))).join(' ');
  const [x, y] = points;
  // A line of no length still shows as a dot, because its ends are round.
  if (points.length === 2) return `M${say(x, y)}h0.01`;
  let path = `M${say(x, y)}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    const [ax, ay, bx, by] = [points[i], points[i + 1], points[i + 2], points[i + 3]];
    path += `Q${say(ax, ay, (ax + bx) / 2, (ay + by) / 2)}`;
  }
  return `${path}L${say(points.at(-2)!, points.at(-1)!)}`;
}

/** The same line with fewer points: those that are off by less than `most` say nothing. */
export function thinLine(points: readonly number[], most: number): number[] {
  const last = points.length / 2 - 1;
  if (last < 2) return [...points];
  const kept = new Set([0, last]);
  const parts: [from: number, to: number][] = [[0, last]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [from, to] = part;
    let [far, at] = [most, 0];
    for (let i = from + 1; i < to; i++) {
      const off = offPiece(
        points[i * 2],
        points[i * 2 + 1],
        points[from * 2],
        points[from * 2 + 1],
        points[to * 2],
        points[to * 2 + 1],
      );
      if (off > far) [far, at] = [off, i];
    }
    if (at === 0) continue;
    kept.add(at);
    parts.push([from, at], [at, to]);
  }
  return points.filter((_, i) => kept.has(i >> 1));
}
