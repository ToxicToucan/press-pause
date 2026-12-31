/** The built-in covers: which drawing and which colors a game gets. */

import type { Genre } from '@/domain/games/game';

import {
  coverHeight,
  coverWidth,
  genreScenes,
  scenes,
  type Scene,
  type SceneName,
  type Shade,
} from './cover-scenes';

// The classic 4 by 4 Bayer matrix.
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Every theme has these four sets of cover colors, and any scene can use any of them. */
export const coverPalettes = ['door', 'light', 'peaks', 'trees'] as const;
export type CoverPalette = (typeof coverPalettes)[number];

type CoverPick = { scene: SceneName; palette: CoverPalette; mirrored: boolean };

export type CoverArt = {
  /** The most common shade. Paint the whole cover with it first. */
  base: number;
  /** How many squares each shade fills. */
  totals: number[];
  /** One SVG path for each other shade. */
  layers: { shade: number; path: string }[];
};

/**
 * Paints a scene and turns it into a few paths, one for each shade. First every dot gets a shade. Then dots
 * of the same shade in a row become one piece, which is far less to draw than thousands of dots.
 */
function draw(scene: Scene, W: number, H: number): CoverArt {
  const rows: number[][] = [];
  const totals = [0, 0, 0, 0];
  for (let y = 0; y < H; y++) {
    const row: number[] = [];
    for (let x = 0; x < W; x++) {
      let shade: Shade = 0;
      scene(x, y, {
        put: (value) => {
          shade = value;
        },
        dither: (amount, a, b) => {
          shade = amount * 16 > bayer[(y % 4) * 4 + (x % 4)] + 0.5 ? b : a;
        },
      });
      row.push(shade);
      totals[shade]++;
    }
    rows.push(row);
  }

  // The shade there is most of becomes the background and needs no path at all.
  const base = totals.indexOf(Math.max(...totals));
  const paths = ['', '', '', ''];
  rows.forEach((row, y) => {
    for (let x = 0; x < W;) {
      const start = x;
      while (x < W && row[x] === row[start]) x++;
      // Slightly tall rows overlap, which hides hairline gaps between them.
      if (row[start] !== base) paths[row[start]] += `M${start} ${y}h${x - start}v1.08h${start - x}z`;
    }
  });
  return {
    base,
    totals,
    layers: paths.map((path, shade) => ({ shade, path })).filter((layer) => layer.path),
  };
}

const finished = new Map<SceneName, CoverArt>();

/** The painted scene of a cover. Each is painted once and shared by all games that have it. */
export function coverArt(scene: SceneName): CoverArt {
  let art = finished.get(scene);
  if (!art) {
    art = draw(scenes[scene], coverWidth, coverHeight);
    finished.set(scene, art);
  }
  return art;
}

/** Every picture that suits a genre, ordered so that the next one is a new scene. */
function picksFor(genre: Genre | null): CoverPick[] {
  const names = (genre && genreScenes[genre]) ?? (Object.keys(scenes) as SceneName[]);
  return [false, true].flatMap((mirrored) =>
    coverPalettes.flatMap((_, shift) =>
      names.map((scene, index) => ({
        scene,
        palette: coverPalettes[(index + shift) % coverPalettes.length],
        mirrored,
      })),
    ),
  );
}

/** What gets saved with a game once the player picks a picture, such as "peaks.light.m". */
const toCode = ({ scene, palette, mirrored }: CoverPick) =>
  [scene, palette, ...(mirrored ? ['m'] : [])].join('.');

/**
 * The scene, colors and direction from the short text that is kept with the game. Null when this version
 * doesn't know them.
 */
function fromCode(code: string): CoverPick | null {
  const [scene, palette, flag] = code.split('.');
  const known = scene in scenes && (coverPalettes as readonly string[]).includes(palette);
  return known
    ? { scene: scene as SceneName, palette: palette as CoverPalette, mirrored: flag === 'm' }
    : null;
}

type CoverOwner = { id: string; genre: Genre | null; cover: string | null };

/** The picked picture, or one chosen from the id so it stays the same everywhere. */
export function coverFor({ id, genre, cover }: CoverOwner): CoverPick {
  const picked = cover && fromCode(cover);
  if (picked) return picked;
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619) >>> 0;
  }
  const picks = picksFor(genre);
  return picks[(hash >>> 8) % picks.length];
}

/** Every scene once, the ones for this genre first. */
export function builtInCovers(genre: Genre | null): string[] {
  const all = [...picksFor(genre), ...picksFor(null)];
  return all
    .filter(({ scene }, index) => all.findIndex((other) => other.scene === scene) === index)
    .map(toCode);
}

/** What the app would pick for the game, ready to save. */
export const defaultCover = (owner: CoverOwner) => toCode(coverFor({ ...owner, cover: null }));
