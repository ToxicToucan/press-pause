/** The map each game was left on, until the app closes. */
const left = new Map<string, string>();

export const keepLastMap = (gameId: string, map: string) => void left.set(gameId, map);
export const lastMap = (gameId: string) => left.get(gameId);
