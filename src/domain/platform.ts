/** Names as the game lookup writes them, and as players do. Compared in small letters. */
const short: Record<string, string> = {
  'nintendo switch': 'NS',
  switch: 'NS',
  'switch 2': 'NS2',
  'nintendo switch 2': 'NS2',
  'nintendo entertainment system': 'NES',
  'family computer': 'FC',
  'family computer disk system': 'FDS',
  'super nintendo entertainment system': 'SNES',
  'super nintendo': 'SNES',
  'super famicom': 'SFC',
  'nintendo 64': 'N64',
  'nintendo gamecube': 'GCN',
  'nintendo ds': 'DS',
  'nintendo dsi': 'DSi',
  'nintendo 3ds': '3DS',
  'new nintendo 3ds': 'N3DS',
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
  'commodore c64/128/max': 'C64',
};

/** A name that leaves room for the year under a cover on a closed iPhone Duo, so four letters or so. One that isn't known stays as it is. */
export const shortPlatform = (name: string) => short[name.trim().toLowerCase()] ?? name;

const cartridges = new Set(
  ['NS', 'NS2', 'NES', 'FC', 'SNES', 'SFC', 'N64', 'DS', 'DSi', '3DS', 'N3DS', 'GBC', 'GBA', 'VB', 'Vita', 'GEN', 'MD', 'SMS', 'GG', 'TG-16', 'C64', 'Game Boy', 'Atari 2600'].map(
    (name) => name.toLowerCase(),
  ),
);
/** Whether its games came as something with edges. The rest get a disc, also a system nobody knows. */
export const hasCartridges = (name: string | null) => name !== null && cartridges.has(shortPlatform(name).toLowerCase());
