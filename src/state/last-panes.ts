/** Which tabs were open in Focus Mode for each game, until the app closes. */

import type { OpenPanes } from '@/domain/games/focus';

const left = new Map<string, OpenPanes>();

export const keepLastPanes = (gameId: string, open: OpenPanes) => void left.set(gameId, open);
export const lastPanes = (gameId: string) => left.get(gameId);
