/**
 * Made-up companies and consoles, in the way some video games make fun of real brands. The names are the owner's.
 * They are only on the boxes, and the real name of a system always stays readable there. Everything about them is in
 * here, in `config/console-names.ts` and in `assets/console-logos.json`.
 */
import { shortPlatform } from '@/domain/games/platform';

export type ConsoleJoke = {
  /** Its logo in `assets/console-logos.json`. */
  logo: string;
  /** With the company, as VoiceOver says it. */
  name: string;
  /** About something everyone remembers of its boxes. */
  gag: string;
  slogan: string;
  /** On a spine: whole, and for one without the room. */
  spine: readonly [string, string];
  /** How much of its disc is in the case. */
  disc?: number;
};

const sue = 'Sueyoubro';
const jokes: Record<string, ConsoleJoke> = {
  nes: {
    logo: 'NES',
    gag: 'Screenshots are from a better game',
    name: `${sue} Evidence System`,
    slogan: 'Do not blow on the evidence.',
    spine: ['Evidence', 'ES'],
  },
  fds: {
    logo: 'FDS',
    gag: 'The end is on side B. So is the start.',
    name: `${sue} Disk Evidence`,
    slogan: 'Please turn over the evidence.',
    spine: ['Disk Evidence', 'DE'],
  },
  snes: {
    logo: 'SNES',
    gag: 'This corner gets crushed first',
    name: `${sue} Super Evidence System`,
    slogan: 'Now with more evidence.',
    spine: ['Super Evidence', 'SES'],
  },
  n64: {
    logo: 'N64',
    gag: 'Needs a Pak. So does the Pak.',
    name: `${sue} Lawsuit 69`,
    slogan: 'Three handles. Two hands. Zero refunds.',
    spine: ['Lawsuit 69', 'L69'],
  },
  gcn: {
    logo: 'GCN',
    gag: 'Saves need 60 blocks. Card has 59.',
    name: `${sue} Court Cube`,
    slogan: 'It has a handle. Seats twelve.',
    spine: ['Court Cube', 'CC'],
  },
  wii: {
    logo: 'Wii',
    gag: 'Wear the strap. Say goodbye to the TV.',
    name: `${sue} Fee`,
    slogan: 'Charged by the swing.',
    spine: ['Fee', 'Fee'],
  },
  'wii u': {
    logo: 'WiiU',
    gag: 'Not an add-on. We should have said so.',
    name: `${sue} Fee You`,
    slogan: 'You forgot this one, too.',
    spine: ['Fee You', 'FY'],
  },
  ns: {
    logo: 'NS',
    gag: 'Case is 96% air. Do not lick the card.',
    name: `${sue} Settle`,
    slogan: 'On the sofa or out of court.',
    spine: ['Settle', 'Settle'],
  },
  ns2: {
    logo: 'NS2',
    gag: 'Contains a key. The game is elsewhere.',
    name: `${sue} Settle 2`,
    slogan: 'Same terms. Higher price.',
    spine: ['Settle 2', 'S2'],
  },
  gb: {
    logo: 'GB',
    gag: '4 batteries not included. Neither is light.',
    name: `${sue} Case Boy`,
    slogan: 'It will outlive your lawyer.',
    spine: ['Case Boy', 'CB'],
  },
  gbc: {
    logo: 'GBC',
    gag: 'Shown in color. Sold in gray.',
    name: `${sue} Case Boy Color`,
    slogan: 'Same case. New fee.',
    spine: ['Case Boy Color', 'CBC'],
  },
  gba: {
    logo: 'GBA',
    gag: 'Tilt box toward the sun to read',
    name: `${sue} Case Boy Appeal`,
    slogan: 'Denied. Too dark to read.',
    spine: ['Case Boy Appeal', 'CBA'],
  },
  ds: {
    logo: 'DS',
    gag: 'Manual inside, in 9 languages. Pen not.',
    name: `${sue} Dual Subpoena`,
    slogan: 'Two screens. One lost pen.',
    spine: ['Dual Subpoena', 'Dual'],
  },
  '3ds': {
    logo: '3DS',
    gag: 'This picture is 3D. Trust us.',
    name: `${sue} Triple Subpoena`,
    slogan: 'Headaches included.',
    spine: ['Triple Subpoena', 'Tri'],
  },
  vb: {
    logo: 'VB',
    gag: 'Box printed in every color we had',
    name: `${sue} Real Red Boi`,
    slogan: 'See red. Only red.',
    spine: ['Real Red Boi', 'RRB'],
  },
  ps1: {
    logo: 'PS1',
    gag: 'Hinge comes pre-broken',
    name: 'Sans RealDisc 1',
    slogan: 'It’s a whole disc.',
    spine: ['RealDisc 1', 'RD1'],
  },
  ps2: {
    logo: 'PS2',
    gag: 'Memory card slot inside. Holds dust.',
    name: 'Sans RealDisc 2',
    slogan: 'Most of a disc.',
    spine: ['RealDisc 2', 'RD2'],
    disc: 0.75,
  },
  ps3: {
    logo: 'PS3',
    gag: 'Installs in 45 minutes. Then updates.',
    name: 'Sans RealDisc 3',
    slogan: 'Half a disc. Same price.',
    spine: ['RealDisc 3', 'RD3'],
    disc: 0.5,
  },
  ps4: {
    logo: 'PS4',
    gag: 'Day one update: bigger than the disc',
    name: 'Sans RealDisc 4',
    slogan: 'Please wait for the rest.',
    spine: ['RealDisc 4', 'RD4'],
    disc: 0.25,
  },
  ps5: {
    logo: 'PS5',
    gag: 'Open for one sheet of paper',
    name: 'Sans RealDisc 5',
    slogan: 'Disc not included.',
    spine: ['RealDisc 5', 'RD5'],
    disc: 0,
  },
  psp: {
    logo: 'PSP',
    gag: 'A disc in a shell in a case in a drawer',
    name: 'Sans RealDisc Brick',
    slogan: 'One update away from its name.',
    spine: ['RDB', 'RDB'],
  },
  vita: {
    logo: 'Vita',
    gag: 'Memory card costs more than this',
    name: 'Sans RealDisc Mortis',
    slogan: 'Not a disc. Never was.',
    spine: ['RDM', 'RDM'],
  },
  xbox: {
    logo: 'Xbox',
    gag: 'This case is not green. Stop asking.',
    name: 'Red Ring Z-Sphere',
    slogan: 'Lift with your knees.',
    spine: ['Z-Sphere', 'Z-S'],
  },
  x360: {
    logo: 'X360',
    gag: 'Disc 1 of 4. Do not bump the console.',
    name: 'Red Ring Z-Sphere 180',
    slogan: 'Turn around. Take it back.',
    spine: ['Z-Sphere 180', '180'],
  },
  xb1: {
    logo: 'XB1',
    gag: 'Disc is for decoration. Please wait.',
    name: 'Red Ring Z-Sphere None',
    slogan: 'It’s our third.',
    spine: ['Z-Sphere None', 'None'],
  },
  xsx: {
    logo: 'XSX',
    gag: 'Smart delivery. Name came separately.',
    name: 'Red Ring Z-Sphere Series Why',
    slogan: 'Good question.',
    spine: ['Series Why', 'Why'],
  },
  xss: {
    logo: 'XSS',
    gag: 'Disc does not fit. Nice case, though.',
    name: 'Red Ring Z-Sphere Series Less',
    slogan: 'The same, but less of it.',
    spine: ['Series Less', 'Less'],
  },
  sms: {
    logo: 'SMS',
    gag: 'Free graph paper on every box',
    name: 'Nada Apprentice System',
    slogan: 'Someone else got the job.',
    spine: ['Apprentice', 'NAS'],
  },
  gen: {
    logo: 'GEN',
    gag: 'Hang tab for stores. Not for you.',
    name: 'Nada Exodus',
    slogan: 'It’s cool. It told us so.',
    spine: ['Nada Exodus', 'Exodus'],
  },
  'sega cd': {
    logo: 'SCD',
    gag: 'Taller than your shelf. On purpose.',
    name: 'Nada Vinyl',
    slogan: 'The movies are this big.',
    spine: ['Nada Vinyl', 'Vinyl'],
  },
  saturn: {
    logo: 'Saturn',
    gag: 'Foam block included. Guard it.',
    name: 'Nada Uranus',
    slogan: 'In stores since an hour ago.',
    spine: ['Nada Uranus', 'Uranus'],
  },
  dc: {
    logo: 'DC',
    gag: 'Cracks if you look at it',
    name: 'Nada Nightmare',
    slogan: 'You’ll wake up too soon.',
    spine: ['Nightmare', 'NN'],
  },
  gg: {
    logo: 'GG',
    gag: '6 batteries per level',
    name: 'Nada Neutral',
    slogan: 'Six batteries. Going nowhere.',
    spine: ['Nada Neutral', 'Neutral'],
  },
};
/** The same machine under another name, or a newer make of it. */
const same: Record<string, string> = { fc: 'nes', sfc: 'snes', md: 'gen', dsi: 'ds', n3ds: '3ds' };
const floppy: ConsoleJoke = {
  logo: 'PC',
  gag: 'Big box. Small floppy. It happens.',
  name: 'PP Floppy',
  slogan: 'Performance may vary.',
  spine: ['PP Floppy', 'PP'],
};
const dvd: ConsoleJoke = {
  logo: 'PC DVD',
  gag: 'Code is on the manual. Good luck.',
  name: 'PP DVD',
  slogan: 'Updating the launcher first.',
  spine: ['PP DVD', 'PP'],
};
/** Drawn as the console they are plugged in to. Their boxes keep their own names. */
const pluggedInto: Record<string, string> = { psvr: 'ps4', psvr2: 'ps5', web: 'pc' };
/** For one without a system. It never says PC, because the app doesn't know. */
const none: ConsoleJoke = {
  logo: 'No console',
  gag: 'Fits every console. We checked none.',
  name: 'PP',
  slogan: 'Runs on something. Probably.',
  spine: ['PP', 'PP'],
};

/** Null for a system without a joke, which keeps its real name. */
export function consoleJoke(platform: string | null, isBigBox: boolean): ConsoleJoke | null {
  if (!platform?.trim()) return none;
  const name = shortPlatform(platform).toLowerCase();
  if (name === 'pc') return isBigBox ? floppy : dvd;
  const known = Object.hasOwn(same, name) ? same[name] : name;
  return Object.hasOwn(jokes, known) ? jokes[known] : null;
}

/** Which drawing in `console-art.ts` goes with a system. Without one it is the PP. */
export function artIdOf(platform: string | null): string {
  if (!platform?.trim()) return 'pc';
  const name = shortPlatform(platform).toLowerCase();
  if (Object.hasOwn(pluggedInto, name)) return pluggedInto[name];
  return Object.hasOwn(same, name) ? same[name] : name;
}

/** An age rating that rates the player, one for each company. */
export const ratingOf = ({ name }: ConsoleJoke): readonly [string, string] =>
  name.startsWith(sue)
    ? ['OK', 'Ask a lawyer']
    : name.startsWith('Sans')
      ? ['13½', 'Or tall for 12']
      : name.startsWith('Red Ring')
        ? ['30+', 'Mind your back']
        : name.startsWith('Nada')
          ? ['A', 'Almost anyone']
          : ['?', 'See the forum'];
