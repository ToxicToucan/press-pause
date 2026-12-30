/** The names of consoles and other systems, long and short. */

import { bare } from '@/domain/world/person';

/** Names as the game lookup writes them, and as players do. Compared in small letters. */
const short: Record<string, string> = {
  'nintendo switch': 'NS',
  switch: 'NS',
  'switch 2': 'NS2',
  'nintendo switch 2': 'NS2',
  'nintendo entertainment system': 'NES',
  'family computer': 'FC',
  'family computer disk system': 'FDS',
  'famicom disk system': 'FDS',
  'super nintendo entertainment system': 'SNES',
  'super nintendo': 'SNES',
  'super famicom': 'SFC',
  'nintendo 64': 'N64',
  'nintendo gamecube': 'GCN',
  'nintendo ds': 'DS',
  'nintendo dsi': 'DSi',
  'nintendo 3ds': '3DS',
  'new nintendo 3ds': 'N3DS',
  'game boy': 'GB',
  'game boy color': 'GBC',
  'game boy advance': 'GBA',
  'virtual boy': 'VB',
  famicom: 'FC',
  gamecube: 'GCN',
  'xbox 360': 'X360',
  'xbox one': 'XB1',
  dreamcast: 'DC',
  playstation: 'PS1',
  'playstation 2': 'PS2',
  'playstation 3': 'PS3',
  'playstation 4': 'PS4',
  'playstation 5': 'PS5',
  'playstation portable': 'PSP',
  'playstation vita': 'Vita',
  'playstation vr': 'PSVR',
  'playstation vr2': 'PSVR2',
  'xbox series x|s': 'XSX',
  'xbox series x': 'XSX',
  'xbox series s': 'XSS',
  'pc (microsoft windows)': 'PC',
  windows: 'PC',
  'web browser': 'Web',
  'sega mega drive/genesis': 'GEN',
  'sega genesis': 'GEN',
  'sega mega drive': 'MD',
  'sega master system/mark iii': 'SMS',
  'sega master system': 'SMS',
  'sega game gear': 'GG',
  'sega saturn': 'Saturn',
  'sega cd': 'Sega CD',
  'turbografx-16/pc engine': 'TG-16',
  'turbografx-16': 'TG-16',
  'pc engine': 'TG-16',
  'commodore c64/128/max': 'C64',
  'commodore 64': 'C64',
};

/** A name that leaves room for the year under a cover on a closed iPhone Duo, so four letters or so. One that isn't known stays as it is. */
export const shortPlatform = (name: string) => {
  const known = name.trim().toLowerCase();
  return Object.hasOwn(short, known) ? short[known] : name;
};

/**
 * The names to pick from, newest first. Each has a box of its own kind in
 * `box-kinds.ts`, and a test checks that. Any other name can be typed.
 */
export const platformGroups: Record<string, readonly string[]> = {
  Nintendo: [
    'Nintendo Switch 2',
    'Nintendo Switch',
    'Wii U',
    'Wii',
    'Nintendo GameCube',
    'Nintendo 64',
    'Super Nintendo',
    'Super Famicom',
    'NES',
    'Famicom',
    'Famicom Disk System',
    'New Nintendo 3DS',
    'Nintendo 3DS',
    'Nintendo DSi',
    'Nintendo DS',
    'Game Boy Advance',
    'Game Boy Color',
    'Game Boy',
    'Virtual Boy',
  ],
  PlayStation: [
    'PlayStation 5',
    'PlayStation 4',
    'PlayStation 3',
    'PlayStation 2',
    'PlayStation',
    'PlayStation Vita',
    'PlayStation Portable',
    'PlayStation VR2',
    'PlayStation VR',
  ],
  Xbox: ['Xbox Series X', 'Xbox Series S', 'Xbox One', 'Xbox 360', 'Xbox'],
  Sega: [
    'Dreamcast',
    'Sega Saturn',
    'Sega CD',
    'Sega Genesis',
    'Sega Mega Drive',
    'Sega Master System',
    'Sega Game Gear',
  ],
  'PC and others': ['PC', 'TurboGrafx-16', 'Commodore 64', 'Atari 2600'],
};
const listed = Object.values(platformGroups).flat();

const codeOf = (name: string) => shortPlatform(name).trim().toLowerCase();

/** PS2 and PlayStation 2 are the same one. */
export const isSamePlatform = (one: string, other: string) => codeOf(one) === codeOf(other);

/** The ones on these games, most used first. Each shows once, however it was written. */
export function platformsOn(games: { platform: string | null }[], most: number): string[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const { platform } of games) {
    if (!platform?.trim()) continue;
    const code = codeOf(platform);
    const known = counts.get(code);
    if (known) known.count++;
    else
      counts.set(code, { name: listed.find((name) => codeOf(name) === code) ?? platform.trim(), count: 1 });
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, most)
    .map(({ name }) => name);
}

const letters = (text: string) => bare(text).replace(/\s/g, '');

/** Finds one by any of its names, such as "ps2" or "mega drive". `own` are names the player typed before. */
export function findPlatforms(typed: string, own: string[] = []): string[] {
  const wanted = letters(typed);
  if (!wanted) return [];
  const all = [...listed, ...own.filter((name) => !listed.some((other) => isSamePlatform(name, other)))];
  const found = all.flatMap((name) => {
    const code = codeOf(name);
    const names = [name, code, ...Object.keys(short).filter((other) => short[other].toLowerCase() === code)];
    const fits = names.map(letters).filter((other) => other.includes(wanted));
    if (fits.length === 0) return [];
    return [
      { name, rank: fits.includes(wanted) ? 0 : fits.some((other) => other.startsWith(wanted)) ? 1 : 2 },
    ];
  });
  return found.sort((a, b) => a.rank - b.rank).map(({ name }) => name);
}
