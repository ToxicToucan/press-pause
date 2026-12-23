/** The tab each game was left on, until the app closes. */
const left = new Map<string, string>();

export const keepLastTab = (gameId: string, tab: string) => void left.set(gameId, tab);
export const lastTab = (gameId: string) => left.get(gameId);
