/** A saved photo: a JPEG in base64. */
export type Photo = { data: string; width: number; height: number };

/**
 * Which part of a photo shows. x and y run from 0, the left or top edge, to 1,
 * the right or bottom one, and a zoom of 1 just fills the space. No sizes in it,
 * so one crop works for every shape of banner. The photo itself is never cut.
 */
export type Crop = { x: number; y: number; zoom: number };
export type Size = { width: number; height: number };

export const centered: Crop = { x: 0.5, y: 0.5, zoom: 1 };
export const isCentered = ({ x, y, zoom }: Crop) => x === 0.5 && y === 0.5 && zoom === 1;
export const mostZoom = 3;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const checkCrop = ({ x, y, zoom }: Crop): Crop => ({
  x: clamp(Number.isFinite(x) ? x : 0.5, 0, 1),
  y: clamp(Number.isFinite(y) ? y : 0.5, 0, 1),
  zoom: clamp(Number.isFinite(zoom) ? zoom : 1, 1, mostZoom),
});

const prefix = 'photo:';

/** Fit shows the whole photo with a blurred copy around it. Fill crops it. Null picks by its shape. */
export type Fitting = 'fit' | 'fill' | null;

/** What is saved for a game's cover or banner, such as "photo:1f0c@0.5,0.25,1.5" or, with a fitting, "…,1.5,fit". */
export function photoCode(id: string, crop: Crop = centered, fitting: Fitting = null): string {
  const { x, y, zoom } = checkCrop(crop);
  const numbers = [x, y, zoom].map((value) => Number(value.toFixed(4)));
  return `${prefix}${id}@${[...numbers, ...(fitting ? [fitting] : [])].join(',')}`;
}

/** Null when the code is a built-in picture. */
export const photoIdOf = (code: string | null) =>
  code?.startsWith(prefix) ? code.slice(prefix.length).split('@')[0] : null;

export function cropOf(code: string | null): Crop {
  const [x, y, zoom] = (code?.split('@')[1] ?? '').split(',').map((part) => (part ? Number(part) : NaN));
  return checkCrop({ x: x ?? NaN, y: y ?? NaN, zoom: zoom ?? NaN });
}

export function fittingOf(code: string | null): Fitting {
  const last = code?.split('@')[1]?.split(',')[3];
  return last === 'fit' || last === 'fill' ? last : null;
}

/** Filling a frame may cut off this much of a photo before the whole of it shows instead. */
const mostCut = 0.15;

/** Whether the whole photo shows. A photo the player moved or zoomed keeps filling its frame. */
export function showsWhole(photo: Size, box: Size, crop: Crop, fitting: Fitting): boolean {
  if (fitting) return fitting === 'fit';
  const [one, other] = [photo.width / photo.height, box.width / box.height];
  return isCentered(crop) && 1 - Math.min(one / other, other / one) > mostCut;
}

/** Where the whole photo goes so that the chosen part fills the box. */
export function placePhoto(photo: Size, box: Size, { x, y, zoom }: Crop) {
  const scale = Math.max(box.width / photo.width, box.height / photo.height) * zoom;
  const width = photo.width * scale;
  const height = photo.height * scale;
  return { width, height, left: (box.width - width) * x, top: (box.height - height) * y };
}

/** The crop after dragging by x and y points and pinching by `scale`, around the middle of the box. */
export function moveCrop(
  photo: Size,
  box: Size,
  from: Crop,
  by: { x: number; y: number; scale: number },
): Crop {
  const zoom = clamp(from.zoom * by.scale, 1, mostZoom);
  const before = placePhoto(photo, box, from);
  const after = placePhoto(photo, box, { ...from, zoom });
  const along = (side: 'x' | 'y', start: number, old: number, size: number, space: number) => {
    const slack = space - size;
    if (slack > -0.5) return from[side];
    const middle = (space / 2 - start) / old;
    return (space / 2 - middle * size + by[side]) / slack;
  };
  return checkCrop({
    x: along('x', before.left, before.width, after.width, box.width),
    y: along('y', before.top, before.height, after.height, box.height),
    zoom,
  });
}
