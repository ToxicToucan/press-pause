/** What a PC and the browser preview use in place of web-answer.ts. The bundler picks it because of `.web` in its name. */

import { desktop } from '@/config/desktop';

/** On a PC the program around the page asks, because a page may not read what another site says. */
export async function askWeb(address: string, signal: AbortSignal): Promise<unknown> {
  if (desktop)
    return JSON.parse(new TextDecoder().decode(await desktop.ask<ArrayBuffer>('look_up', { address })));
  const answer = await fetch(address, { signal });
  if (!answer.ok) throw new Error(`The lookup answered ${answer.status}.`);
  return answer.json();
}

export async function reachPicture(address: string): Promise<string> {
  if (!desktop) return address;
  const bytes = await desktop.ask<ArrayBuffer>('look_up', { address });
  return new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(new Blob([bytes], { type: 'image/jpeg' }));
  });
}
