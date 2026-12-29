/** What the browser preview uses in place of sound-player.ts. The bundler picks it because of `.web` in its name. */

import { Asset } from 'expo-asset';

let sounds: string[] = [];

export async function loadSounds(files: number[]): Promise<void> {
  sounds = files.map((file) => Asset.fromModule(file).uri);
}

/** A browser stays quiet until something on the page was tapped. */
export function playSound(index: number) {
  if (sounds[index]) new Audio(sounds[index]).play().catch(() => undefined);
}
