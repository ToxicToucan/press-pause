/**
 * The made-up consoles that stand beside the game being played, drawn from scratch as dots. They belong to the joke
 * names in `console-names.ts` and go away with them. Each is a file of its own in `assets/consoles`, read only when it
 * is shown. To change one, replace its file.
 */
import { pathsOf, type Dots } from '@/domain/basics/pixels';

import { boxKindOf, boxKinds, type BoxKindName } from './box-kinds';
import { artIdOf } from './console-names';

type Spot = { x: number; y: number; w: number; h: number };
/** How a game goes in: into a slot on top, under a lid, on a tray, or not at all. */
export type GoesIn = Spot & { how: 'slot' | 'lid' | 'tray' | 'none'; isUpright?: boolean };

export type ConsoleArt = {
  system: string;
  /** Rows of letters, each a color. A dot is nothing. */
  picture: string[];
  /** The same with its lid up. */
  open?: string[];
  colors: Record<string, string>;
  goes: GoesIn;
  /** How many dots of a cartridge stay in sight. */
  sticks: number;
  switch?: Spot & { on: string[] };
  /** Lamps that go on with it. A ring only changes the dots that have the color `off`. */
  lights: (Spot & { on: string; ring?: boolean; off?: string })[];
  game: {
    what: 'disc' | 'cartridge' | 'card' | 'floppy' | 'shell';
    /** In millimeters. */
    width: number;
    height: number;
    color?: string;
    /** How much of a disc there is. */
    share: number;
  };
  /** The game is part of the picture already. */
  shown?: boolean;
  /** Played once after it is turned on. The last picture stays. */
  then?: Spot & {
    ms: number;
    frames: string[][];
    /** The console from then on, without what stood on it. Else it stays as it was. */
    under?: string[];
    /** Something that leaves with the frame `from`, and flies off the screen. Its poses take turns. */
    flies?: { from: number; x: number; y: number; poses: string[][] };
  };
};

const files: Record<string, () => unknown> = {
  '3ds': () => require('@/assets/consoles/3ds.json'),
  dc: () => require('@/assets/consoles/dc.json'),
  ds: () => require('@/assets/consoles/ds.json'),
  fds: () => require('@/assets/consoles/fds.json'),
  gb: () => require('@/assets/consoles/gb.json'),
  gba: () => require('@/assets/consoles/gba.json'),
  gbc: () => require('@/assets/consoles/gbc.json'),
  gcn: () => require('@/assets/consoles/gcn.json'),
  gen: () => require('@/assets/consoles/gen.json'),
  gg: () => require('@/assets/consoles/gg.json'),
  n64: () => require('@/assets/consoles/n64.json'),
  nes: () => require('@/assets/consoles/nes.json'),
  ns: () => require('@/assets/consoles/ns.json'),
  ns2: () => require('@/assets/consoles/ns2.json'),
  pc: () => require('@/assets/consoles/pc.json'),
  ps1: () => require('@/assets/consoles/ps1.json'),
  ps2: () => require('@/assets/consoles/ps2.json'),
  ps3: () => require('@/assets/consoles/ps3.json'),
  ps4: () => require('@/assets/consoles/ps4.json'),
  ps5: () => require('@/assets/consoles/ps5.json'),
  psp: () => require('@/assets/consoles/psp.json'),
  saturn: () => require('@/assets/consoles/saturn.json'),
  'sega cd': () => require('@/assets/consoles/sega-cd.json'),
  sms: () => require('@/assets/consoles/sms.json'),
  snes: () => require('@/assets/consoles/snes.json'),
  vb: () => require('@/assets/consoles/vb.json'),
  vita: () => require('@/assets/consoles/vita.json'),
  wii: () => require('@/assets/consoles/wii.json'),
  'wii u': () => require('@/assets/consoles/wii-u.json'),
  x360: () => require('@/assets/consoles/x360.json'),
  xb1: () => require('@/assets/consoles/xb1.json'),
  xbox: () => require('@/assets/consoles/xbox.json'),
  xss: () => require('@/assets/consoles/xss.json'),
  xsx: () => require('@/assets/consoles/xsx.json'),
};

const generic = new Map<BoxKindName, ConsoleArt>();
/** The generic one, for a system that was never drawn. What goes in is what the box of that system holds. */
function genericArt(platform: string | null): ConsoleArt {
  const kind = boxKindOf(platform, null);
  const known = generic.get(kind);
  if (known) return known;
  const art = require('@/assets/consoles/any.json') as ConsoleArt;
  const { what, width, height } = boxKinds[kind].holds;
  // A disc is gone once it is in. Of a cartridge a bit stays in sight.
  const sticks = what === 'disc' ? 0 : art.sticks;
  const made = { ...art, sticks, game: { what, width, height, share: 1 } };
  generic.set(kind, made);
  return made;
}

/**
 * The console for a system. A game without one gets the PP, and a system that was never drawn the generic one,
 * so the monitor never stands alone. Null with the jokes off: then there is no console, and everything still works.
 */
export function consoleArtOf(platform: string | null, hasJokes: boolean): ConsoleArt | null {
  const id = hasJokes ? artIdOf(platform) : null;
  if (id === null) return null;
  return Object.hasOwn(files, id) ? (files[id]() as ConsoleArt) : genericArt(platform);
}

type ConsoleLook = { isOn: boolean; isLidUp?: boolean; isAfter?: boolean };

/** The dots of a console, with its lid up or its lights on. */
function dotsOf(art: ConsoleArt, { isOn, isLidUp, isAfter }: ConsoleLook): Dots {
  const shut = (isAfter && art.then?.under) || art.picture;
  const dots: Dots = ((isLidUp && art.open) || shut).map((row) =>
    [...row].map((dot) => art.colors[dot] ?? null),
  );
  if (!isOn) return dots;
  const paint = (
    { x, y, w, h }: Spot,
    color: (dx: number, dy: number, was: string | null) => string | null,
  ) => {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++)
        if (dots[y + dy]?.[x + dx] !== undefined) dots[y + dy][x + dx] = color(dx, dy, dots[y + dy][x + dx]);
  };
  for (const light of art.lights)
    if (light.ring) paint(light, (_x, _y, was) => (was === light.off ? light.on : was));
  if (art.switch) {
    const { on } = art.switch;
    paint(art.switch, (dx, dy, was) => art.colors[on[dy]?.[dx]] ?? was);
  }
  for (const light of art.lights) if (!light.ring) paint(light, () => light.on);
  return dots;
}

const known = new Map<string, ReturnType<typeof pathsOf>>();
/** What to draw, worked out once for each console and look. */
export function consolePaths(art: ConsoleArt, look: ConsoleLook) {
  const key = `${art.system} ${look.isOn} ${Boolean(look.isLidUp && art.open)} ${Boolean(look.isAfter)}`;
  const paths = known.get(key) ?? pathsOf(dotsOf(art, look));
  known.set(key, paths);
  return paths;
}

/** One picture of what happens after it is turned on, to lay over the console at `then`. */
export const burnPaths = ({ colors, then }: ConsoleArt, frame: number) =>
  pathsOf((then?.frames[frame] ?? []).map((row) => [...row].map((dot) => colors[dot] ?? null)));

/** What flies away from it, in each of its poses. */
export const flyerPaths = ({ colors, then }: ConsoleArt) =>
  (then?.flies?.poses ?? []).map((pose) =>
    pathsOf(pose.map((row) => [...row].map((dot) => colors[dot] ?? null))),
  );
