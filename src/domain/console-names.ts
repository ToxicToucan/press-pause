/**
 * Made-up companies and consoles, in the way some video games make fun of real brands. The names are the owner's.
 * They are only on the boxes, and the real name of a system always stays readable there. Everything about them is in
 * here, in `config/console-names.ts` and in `assets/console-logos.json`.
 */
import { shortPlatform } from './platform';

export type ConsoleJoke = {
  /** Its logo in `assets/console-logos.json`. */
  logo: string;
  /** With the company, as VoiceOver says it. */
  name: string;
  slogan: string;
  /** On a spine: whole, and for one without the room. */
  spine: readonly [string, string];
  /** How much of its disc is in the case. */
  disc?: number;
};

const sue = 'Sueyoubro';
const jokes: Record<string, ConsoleJoke> = {
  nes: { logo: 'NES', name: `${sue} Evidence System`, slogan: 'Do not blow on the evidence.', spine: ['Evidence', 'ES'] },
  snes: { logo: 'SNES', name: `${sue} Super Evidence System`, slogan: 'Now with more evidence.', spine: ['Super Evidence', 'SES'] },
  n64: { logo: 'N64', name: `${sue} Lawsuit 64`, slogan: 'Three handles. Two hands. Zero refunds.', spine: ['Lawsuit 64', 'L64'] },
  gcn: { logo: 'GCN', name: `${sue} Court Cube`, slogan: 'It has a handle. Seats twelve.', spine: ['Court Cube', 'CC'] },
  wii: { logo: 'Wii', name: `${sue} Fee`, slogan: 'Charged by the swing.', spine: ['Fee', 'Fee'] },
  'wii u': { logo: 'WiiU', name: `${sue} Fee You`, slogan: 'You forgot this one, too.', spine: ['Fee You', 'FY'] },
  ns: { logo: 'NS', name: `${sue} Settle`, slogan: 'On the sofa or out of court.', spine: ['Settle', 'Settle'] },
  ns2: { logo: 'NS2', name: `${sue} Settle 2`, slogan: 'Same terms. Higher price.', spine: ['Settle 2', 'S2'] },
  'game boy': { logo: 'GB', name: `${sue} Case Boy`, slogan: 'It will outlive your lawyer.', spine: ['Case Boy', 'CB'] },
  gbc: { logo: 'GBC', name: `${sue} Case Boy Color`, slogan: 'Same case. New fee.', spine: ['Case Boy Color', 'CBC'] },
  gba: { logo: 'GBA', name: `${sue} Case Boy Appeal`, slogan: 'Denied. Too dark to read.', spine: ['Case Boy Appeal', 'CBA'] },
  ds: { logo: 'DS', name: `${sue} Dual Subpoena`, slogan: 'Two screens. One lost pen.', spine: ['Dual Subpoena', 'Dual'] },
  '3ds': { logo: '3DS', name: `${sue} Triple Subpoena`, slogan: 'Headaches included.', spine: ['Triple Subpoena', 'Triple'] },
  vb: { logo: 'VB', name: `${sue} Real Red Boi`, slogan: 'See red. Only red.', spine: ['Real Red Boi', 'RRB'] },
  ps1: { logo: 'PS1', name: 'Sans RealDisc 1', slogan: 'It’s a whole disc.', spine: ['RealDisc 1', 'RD1'] },
  ps2: { logo: 'PS2', name: 'Sans RealDisc 2', slogan: 'Most of a disc.', spine: ['RealDisc 2', 'RD2'], disc: 0.75 },
  ps3: { logo: 'PS3', name: 'Sans RealDisc 3', slogan: 'Half a disc. Same price.', spine: ['RealDisc 3', 'RD3'], disc: 0.5 },
  ps4: { logo: 'PS4', name: 'Sans RealDisc 4', slogan: 'Please wait for the rest.', spine: ['RealDisc 4', 'RD4'], disc: 0.25 },
  ps5: { logo: 'PS5', name: 'Sans RealDisc 5', slogan: 'Disc not included.', spine: ['RealDisc 5', 'RD5'], disc: 0 },
  psp: { logo: 'PSP', name: 'Sans RealDisc Brick', slogan: 'One update away from its name.', spine: ['RDB', 'RDB'] },
  vita: { logo: 'Vita', name: 'Sans RealDisc Mortis', slogan: 'Not a disc. Never was.', spine: ['RDM', 'RDM'] },
  xbox: { logo: 'Xbox', name: 'Red Ring Z-Sphere', slogan: 'Lift with your knees.', spine: ['Z-Sphere', 'Z-S'] },
  x360: { logo: 'X360', name: 'Red Ring Z-Sphere 180', slogan: 'Turn around. Take it back.', spine: ['Z-Sphere 180', '180'] },
  xb1: { logo: 'XB1', name: 'Red Ring Z-Sphere None', slogan: 'It’s our third.', spine: ['Z-Sphere None', 'None'] },
  xsx: { logo: 'XSX', name: 'Red Ring Z-Sphere Series Why', slogan: 'Good question.', spine: ['Series Why', 'Why'] },
  xss: { logo: 'XSS', name: 'Red Ring Z-Sphere Series Less', slogan: 'The same, but less of it.', spine: ['Series Less', 'Less'] },
  sms: { logo: 'SMS', name: 'Nada Apprentice System', slogan: 'Someone else got the job.', spine: ['Apprentice', 'NAS'] },
  gen: { logo: 'GEN', name: 'Nada Exodus', slogan: 'It’s cool. It told us so.', spine: ['Nada Exodus', 'Exodus'] },
  'sega cd': { logo: 'SCD', name: 'Nada Vinyl', slogan: 'The movies are this big.', spine: ['Nada Vinyl', 'Vinyl'] },
  saturn: { logo: 'Saturn', name: 'Nada Uranus', slogan: 'In stores since an hour ago.', spine: ['Nada Uranus', 'Uranus'] },
  dc: { logo: 'DC', name: 'Nada Nightmare', slogan: 'You’ll wake up too soon.', spine: ['Nightmare', 'Night'] },
  gg: { logo: 'GG', name: 'Nada Neutral', slogan: 'Six batteries. Going nowhere.', spine: ['Nada Neutral', 'Neutral'] },
};
/** The same machine under another name, or a newer make of it. */
const same: Record<string, string> = { fc: 'nes', sfc: 'snes', md: 'gen', dsi: 'ds', n3ds: '3ds', gb: 'game boy' };
const floppy: ConsoleJoke = { logo: 'PC', name: 'PP Floppy', slogan: 'Did you try reinstalling it?', spine: ['PP Floppy', 'PP'] };
const dvd: ConsoleJoke = { logo: 'PC DVD', name: 'PP DVD', slogan: 'Updating the launcher first.', spine: ['PP DVD', 'PP'] };
/** For one without a system. It never says PC, because the app doesn't know. */
const none: ConsoleJoke = { logo: 'No console', name: 'PP', slogan: 'Runs on something. Probably.', spine: ['PP', 'PP'] };

/** Null for a system without a joke, which keeps its real name. */
export function consoleJoke(platform: string | null, isBigBox: boolean): ConsoleJoke | null {
  if (!platform?.trim()) return none;
  const name = shortPlatform(platform).toLowerCase();
  if (name === 'pc') return isBigBox ? floppy : dvd;
  const known = Object.hasOwn(same, name) ? same[name] : name;
  return Object.hasOwn(jokes, known) ? jokes[known] : null;
}
