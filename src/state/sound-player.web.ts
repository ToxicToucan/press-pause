import { Asset } from 'expo-asset';

let sounds: string[] = [];

export async function loadSounds(files: number[]): Promise<void> {
  sounds = files.map((file) => Asset.fromModule(file).uri);
}

/** A browser stays quiet until something on the page was tapped. */
export function playSound(index: number) {
  if (sounds[index]) new Audio(sounds[index]).play().catch(() => undefined);
}
