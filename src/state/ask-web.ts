/** Asks the lookup server, and fetches the covers it points to. */

import { errorForStatus } from '@/domain/games/lookup';

/** What came back, as it is. Throws for every answer that isn't a good one. */
export async function askWeb(address: string, signal: AbortSignal): Promise<unknown> {
  const answer = await fetch(address, { signal });
  if (!answer.ok) throw errorForStatus(answer.status);
  return answer.json();
}

/** Where a picture on the web can be read from. A phone reads it from where it is. */
export const reachPicture = async (address: string): Promise<string> => address;
