/** The map each game was left on, until the app closes. */
const left = new Map<string, string>();

export const keepLastMap = (gameId: string, map: string) => void left.set(gameId, map);
export const lastMap = (gameId: string) => left.get(gameId);

/** The floor each map was left on. Null is all of them. */
const floors = new Map<string, number | null>();

export const keepLastFloor = (map: string, floor: number | null) => void floors.set(map, floor);
export const lastFloor = (map: string) => floors.get(map);

/** A pin that was just dropped, so the map can show it when the player is back there. */
let dropped: { map: string; pin: string } | null = null;

export const rememberDroppedPin = (map: string, pin: string) => void (dropped = { map, pin });
/** Only answers once. */
export function takeDroppedPin(map: string): string | null {
  if (dropped?.map !== map) return null;
  const { pin } = dropped;
  dropped = null;
  return pin;
}
