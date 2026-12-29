import { consoleArtOf, type ConsoleArt } from '@/domain/console-art';
import type { Game } from '@/domain/game';

/** The console of a game, or null for an unknown system and with the jokes off. */
export const consoleOf = ({ platform }: Pick<Game, 'platform'>, jokes: boolean): ConsoleArt | null => consoleArtOf(platform, jokes);
