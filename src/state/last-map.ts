/** The map each game was left on, until the app closes. */
const left = new Map<string, string>();

export const keepLastMap = (gameId: string, map: string) => void left.set(gameId, map);
export const lastMap = (gameId: string) => left.get(gameId);

/** The floor each map was left on. Null is all of them. */
const floors = new Map<string, number | null>();

export const keepLastFloor = (map: string, floor: number | null) => void floors.set(map, floor);
export const lastFloor = (map: string) => floors.get(map);
