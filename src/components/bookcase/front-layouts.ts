/**
 * How the front of each console's box is laid out, after the box most people remember. Only the plan of it is alike:
 * the words are made up, and nothing on it is copied from a real box. One line for each logo in `console-logos.json`.
 */

/** Paper, what is printed on it, and a third color. */
type Inks = readonly [string, string, string];
export type Pattern = 'slant' | 'lines' | 'sweep' | 'ribs' | 'grooves' | 'rings' | 'eye' | 'grid';
export type BoxFront = {
  /** The strip on top, with the real system on it. */
  top: Inks;
  /** The rest of that strip, where the system stands in a small field at its left. */
  behind?: string;
  /** The color of its plastic. Cardboard has none. */
  shell?: string;
  /** A band with the name of the console from bottom to top, so many millimeters wide. */
  side?: { at: 'left' | 'right'; wide: number; inks: Inks; word: string; pattern?: Pattern };
  /** Beside the cover on a wide box, with the logo and the title. */
  panel?: { inks: Inks; pattern: Pattern };
  /** Around all of it. */
  edge?: { wide: number; color: string; pattern?: Pattern };
};

const clear = '#6d7580';
const black = '#232227';
const red = '#a5302a';
const blue = '#2a5fb8';

const fronts: Record<string, BoxFront> = {
  NES: { top: ['#15141a', '#f1ece0', '#8d8996'], edge: { wide: 8, color: '#15141a' } },
  FDS: { top: ['#651422', '#f7e7b8', '#e3b53c'], shell: '#8e2032' },
  SNES: {
    top: ['#1a1920', '#efeae0', '#77737f'],
    panel: { inks: ['#1a1920', '#efeae0', '#77737f'], pattern: 'lines' },
  },
  N64: {
    top: ['#b9302c', '#fff4e0', '#e8b23c'],
    panel: { inks: ['#b9302c', '#fff4e0', '#e8b23c'], pattern: 'sweep' },
  },
  GB: {
    top: ['#25214a', '#efeae0', '#a09da6'],
    side: {
      at: 'left',
      wide: 23,
      inks: ['#a09da6', '#25214a', '#c9c6cd'],
      word: 'CASE BOY',
      pattern: 'ribs',
    },
  },
  GBC: {
    top: ['#26252d', '#dcd9e0', '#77737f'],
    side: { at: 'left', wide: 23, inks: ['#26252d', '#dcd9e0', '#77737f'], word: 'CASE BOY COLOR' },
  },
  GBA: {
    top: ['#47398f', '#f4f0ff', '#8d7fd6'],
    side: { at: 'left', wide: 23, inks: ['#47398f', '#f4f0ff', '#8d7fd6'], word: 'APPEAL' },
  },
  VB: {
    top: ['#0d0b0e', '#ff4a52', '#5e141b'],
    edge: { wide: 5, color: '#b01f2a' },
    side: {
      at: 'right',
      wide: 23,
      inks: ['#0d0b0e', '#ff4a52', '#5e141b'],
      word: 'REAL RED BOI',
      pattern: 'lines',
    },
  },
  GCN: { top: ['#1c1a26', '#d5cff4', '#6a5fae'], shell: '#26252b' },
  Wii: { top: ['#f8f8f4', '#5f5f5b', '#bdbdb8'], shell: '#ecebe5', edge: { wide: 3, color: '#f8f8f4' } },
  WiiU: { top: ['#0f7f9c', '#ffffff', '#7fd3e6'], shell: '#48b5cf' },
  DS: {
    top: ['#17161c', '#f1ece0', '#5b5862'],
    shell: '#26252b',
    side: { at: 'left', wide: 23, inks: ['#17161c', '#f1ece0', '#5b5862'], word: 'DUAL' },
  },
  '3DS': {
    top: ['#f4f2ec', '#b3261e', '#e2a29c'],
    shell: '#ecebe5',
    side: { at: 'right', wide: 23, inks: ['#f4f2ec', '#b3261e', '#e2a29c'], word: 'TRIPLE' },
  },
  NS: { top: ['#c8281f', '#ffffff', '#f08d86'], behind: '#1a1920', shell: '#cfd6da' },
  NS2: { top: ['#c8281f', '#ffffff', '#f08d86'], shell: '#c8281f' },
  PS1: {
    top: ['#131217', '#efeae0', '#5b5862'],
    shell: clear,
    side: {
      at: 'left',
      wide: 23,
      inks: ['#131217', '#efeae0', '#3b3942'],
      word: 'REALDISC 1',
      pattern: 'ribs',
    },
  },
  PS2: { top: ['#121d4d', '#dfe6ff', '#4b62b8'], shell: '#1d1f28' },
  PS3: { top: ['#e9e7e2', '#26252b', '#a5a29c'], shell: '#a9bccb' },
  PS4: { top: ['#1b51a6', '#ffffff', '#7fa6e2'], shell: blue },
  PS5: { top: ['#f8f7f3', '#17161a', '#b9b6b0'], shell: blue },
  PSP: { top: ['#2b2a31', '#efeae0', '#77737f'], shell: '#b9c1c7' },
  Vita: { top: ['#0c659c', '#ffffff', '#7cc0e8'], shell: '#2f7fc2' },
  Xbox: { top: ['#8f1d1d', '#fff1e6', '#d9665a'], shell: red },
  X360: { top: ['#eceae4', '#a3211a', '#c9c6bf'], shell: '#c23a30' },
  XB1: { top: ['#a8251c', '#ffffff', '#e58a82'], shell: red },
  XSX: { top: ['#131217', '#ffffff', '#a8251c'], shell: red },
  XSS: { top: ['#f4f2ec', '#131217', '#a8251c'], shell: red },
  SMS: {
    top: ['#f4f2ec', '#a8251c', '#cfccc4'],
    shell: black,
    edge: { wide: 7, color: '#f4f2ec', pattern: 'grid' },
  },
  GEN: {
    top: ['#bf3a28', '#fff8f0', '#a52c1d'],
    shell: '#1d1c20',
    side: { at: 'left', wide: 25, inks: ['#bf3a28', '#fff8f0', '#a52c1d'], word: 'EXODUS', pattern: 'slant' },
  },
  GG: {
    top: ['#17161c', '#f4f2ec', '#8d8b93'],
    shell: black,
    side: { at: 'left', wide: 25, inks: ['#6b6a70', '#ffffff', '#85838b'], word: 'NEUTRAL', pattern: 'ribs' },
  },
  SCD: {
    top: ['#101a33', '#dfeaff', '#3c5a99'],
    shell: clear,
    side: {
      at: 'left',
      wide: 27,
      inks: ['#101a33', '#dfeaff', '#2c4579'],
      word: 'VINYL',
      pattern: 'grooves',
    },
  },
  Saturn: {
    top: ['#2c2a66', '#ecebe5', '#b9b7d6'],
    shell: clear,
    side: { at: 'left', wide: 27, inks: ['#ecebe5', '#2c2a66', '#b9b7d6'], word: 'URANUS', pattern: 'rings' },
  },
  DC: {
    top: ['#f6f4ee', '#4a3a8c', '#cfc8ea'],
    shell: clear,
    side: {
      at: 'left',
      wide: 23,
      inks: ['#f6f4ee', '#4a3a8c', '#cfc8ea'],
      word: 'NIGHTMARE',
      pattern: 'eye',
    },
  },
  PC: { top: ['#22408c', '#ffffff', '#7f9be0'], edge: { wide: 6, color: '#22408c' } },
  'PC DVD': { top: ['#2b2a30', '#ffffff', '#8d8996'], shell: '#26252b' },
};

/** Undefined without a joke, and for a game without a console, whose box has the colors of its cover. */
export const frontOf = (joke: { logo: string } | null): BoxFront | undefined =>
  joke && Object.hasOwn(fronts, joke.logo) ? fronts[joke.logo] : undefined;

/** The spine goes on in the colors of the front. */
export const spineInks = ({ side, panel, top }: BoxFront): Inks => side?.inks ?? panel?.inks ?? top;
