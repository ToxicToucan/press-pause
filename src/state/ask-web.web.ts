/** What a PC and the browser preview use in place of ask-web.ts. The bundler picks it because of `.web` in its name. */

import { desktop } from '@/config/desktop';
import { errorForStatus } from '@/domain/games/lookup';

/** The program answers with a number when the other side said no, and with words when it can't be reached. */
const fetchOnPc = (address: string) =>
  desktop!.ask<ArrayBuffer>('look_up', { address }).catch((trouble: unknown) => {
    throw /^\d+$/.test(String(trouble)) ? errorForStatus(Number(trouble)) : new Error(String(trouble));
  });

/** On a PC the program around the page asks, because a page may not read what another site says. */
export async function askWeb(address: string, signal: AbortSignal): Promise<unknown> {
  if (desktop) return JSON.parse(new TextDecoder().decode(await fetchOnPc(address)));
  const answer = await fetch(address, { signal });
  if (!answer.ok) throw errorForStatus(answer.status);
  return answer.json();
}

/**
 * An address the page can show. Many websites refuse to give a picture to another page, so on the PC the
 * program around the page fetches it.
 */
export async function reachPicture(address: string): Promise<string> {
  if (!desktop) return address;
  const bytes = await fetchOnPc(address);
  return new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(new Blob([bytes], { type: 'image/jpeg' }));
  });
}
