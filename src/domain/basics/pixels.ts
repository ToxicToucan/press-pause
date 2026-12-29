/** Pictures made of dots: rows of colors, with null where nothing is. */
export type Dots = (string | null)[][];

/**
 * One path for each color, on a grid where a dot is 1 by 1. Dots side by side become one bar, and bars under each
 * other one block, so there is little to draw and no line shows between them.
 */
export function pathsOf(dots: Dots): [color: string, path: string][] {
  const paths = new Map<string, string>();
  const isTaken = dots.map((row) => row.map(() => false));
  dots.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = row[x];
      if (!color || isTaken[y][x]) continue;
      let to = x + 1;
      while (row[to] === color && !isTaken[y][to]) to++;
      const goesOn = (line: number) => {
        for (let at = x; at < to; at++) if (dots[line]?.[at] !== color || isTaken[line][at]) return false;
        return true;
      };
      let down = y + 1;
      while (goesOn(down)) down++;
      for (let line = y; line < down; line++) isTaken[line].fill(true, x, to);
      const wide = to - x;
      paths.set(color, `${paths.get(color) ?? ''}M${x} ${y}h${wide}v${down - y}h-${wide}z`);
    }
  });
  return [...paths];
}
