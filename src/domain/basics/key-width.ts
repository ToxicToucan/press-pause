/** No key in the bar over the keyboard is narrower than this. */
export const leastKey = 46;

/**
 * How wide the keys of a sliding bar are. All of them share the room when they fit. Otherwise the last one in
 * sight is cut somewhere in its middle, so it shows that there is more. `extra` is what a wide key takes on
 * top.
 */
export function keyWidth(room: number, count: number, extra = 0): number {
  if (room <= leastKey) return leastKey;
  if (count * leastKey + extra <= room) return (room - extra) / count;
  const inSight = room / leastKey;
  const whole = Math.floor(inSight);
  const cut = inSight - whole;
  if (cut < 0.3) return whole > 1 ? room / (whole - 0.3) : leastKey;
  return cut > 0.7 ? room / (whole + 0.7) : leastKey;
}
