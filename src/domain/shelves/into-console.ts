/**
 * A box opens over its console and what is in it goes in. One clock says where everything is, so nothing can get out
 * of step, and it can be stopped at any moment.
 */
import { move, times, turnY, type Matrix } from './bookcase';
import type { ConsoleArt } from './console-art';
import { atOneDepth } from './opening-case';
import { pieceOf } from './stand';

export type Rect = { x: number; y: number; width: number; height: number };
type Moment = {
  dim: number;
  box: { x: number; y: number; scale: number; opacity: number; lid: number };
  thing: { x: number; y: number; scaleX: number; scaleY: number; turn: number; opacity: number };
};

/** When each part begins and how long it takes, in ms. */
const comes = 210;
const lidUp = 190;
const falls = 350;
export const intoMs = 635;
/** From here the lid of the console is up, where it has one. */
export const consoleOpens = comes;
const openLid = 158;
/** A box that was opened before it came. */
const openedLid = 134;

type IntoPlan = {
  /** The box, laid out where it waits over the console. */
  box: Rect;
  thing: { width: number; height: number };
  /** Below this line what goes in is out of sight, or null when nothing hides it. */
  cut: number | null;
  from: { x: number; y: number; scale: number };
  isOpen: boolean;
  ends: {
    how: 'slides' | 'lies' | 'bounces' | 'stays';
    y: number;
    scaleX: number;
    scaleY: number;
    aside: number;
  };
};

/** `size` is how large the box is on its shelf, and `top` the first line it may touch. */
export function planInto(
  art: ConsoleArt,
  {
    start,
    size,
    console: machine,
    caseWidth,
    top,
    isOpen,
  }: {
    start: Rect;
    size: { width: number; height: number };
    console: Rect;
    caseWidth: number;
    top: number;
    isOpen: boolean;
  },
): IntoPlan {
  // Everything in the picture of a console is counted in its own large dots. `dot` is how wide one is here.
  const { goes } = art;
  const dot = machine.width / art.picture[0].length;
  const piece = pieceOf(art, dot, caseWidth);
  const [width, height] = [size.width * 1.12, size.height * 1.12];
  const x = machine.x + (goes.x + goes.w / 2) * dot;
  const y = Math.max(top + height / 2 + 8, machine.y - 12 * dot - height * 0.62);
  // Where the picture is cut off, so the thing seems to go in behind it.
  const edge = machine.y + (goes.how === 'slot' ? goes.y : goes.y + goes.h) * dot;
  const middle = machine.y + (goes.y + goes.h / 2) * dot;
  // A disc under a lid or in a slot that stands lies in the picture. On a tray only its edge is left.
  const lies = { how: 'lies' as const, aside: 0 };
  // How it ends depends on the console: it stays in sight, bounces off because it doesn't fit, slides into
  // a slot, stands in one, lies under a lid or goes in on a tray.
  const ends = art.shown
    ? { how: 'stays' as const, y: 0, scaleX: 1, scaleY: 1, aside: 0 }
    : goes.how === 'none'
      ? { how: 'bounces' as const, y: edge - y, scaleX: 1, scaleY: 1, aside: caseWidth * 1.1 }
      : goes.how === 'slot'
        ? {
            how: 'slides' as const,
            y: edge - y + piece.height / 2 - piece.stick,
            scaleX: 1,
            scaleY: 1,
            aside: 0,
          }
        : goes.isUpright
          ? {
              ...lies,
              y: middle - y,
              scaleX: Math.min(1, ((goes.h * dot) / piece.width) * 0.14),
              scaleY: Math.min(1, (goes.h * dot) / piece.height),
            }
          : goes.how === 'lid'
            ? {
                ...lies,
                y: middle - y,
                scaleX: Math.min(1, (goes.w * dot) / piece.width),
                scaleY: Math.min(1, (goes.h * dot) / piece.height),
              }
            : { ...lies, y: edge - y - 2, scaleX: Math.min(1, (goes.w * dot) / piece.width), scaleY: 0.1 };
  return {
    box: { x: x - width / 2, y: y - height / 2, width, height },
    thing: { width: piece.width, height: piece.height },
    cut: goes.how === 'slot' ? edge : null,
    from: { x: start.x + start.width / 2 - x, y: start.y + start.height / 2 - y, scale: start.width / width },
    isOpen,
    ends,
  };
}

const part = (now: number, from: number, lasts: number) => {
  'worklet';
  return Math.max(0, Math.min(1, (now - from) / lasts));
};
const softly = (at: number) => {
  'worklet';
  return 1 - (1 - at) ** 3;
};
const faster = (at: number) => {
  'worklet';
  return at * at;
};

/** Where everything is after that many ms. Places are from where the box waits. */
export function intoAt({ from, box, isOpen, ends, thing }: IntoPlan, now: number): Moment {
  'worklet';
  const near = softly(part(now, 0, comes));
  const [x, y] = [from.x * (1 - near), from.y * (1 - near)];
  const scale = from.scale + (1 - from.scale) * near;
  const lid = isOpen ? openedLid + (openLid - openedLid) * near : openLid * softly(part(now, lidUp, 190));
  const rises = softly(part(now, falls, 80));
  const drops = faster(part(now, falls + 80, 200));
  const up = -box.height * 0.1 * rises;
  const made = {
    x,
    y: y + up,
    scaleX: scale,
    scaleY: scale,
    turn: 0,
    opacity: isOpen || now >= comes + 50 ? 1 : 0,
  };
  if (ends.how === 'stays') made.opacity *= 1 - part(now, comes + 200, 150);
  else if (ends.how === 'bounces') {
    // It doesn't fit, so it hops off to the side.
    const hits = faster(part(now, falls, 130));
    const off = part(now, falls + 130, 150);
    made.y =
      y + (ends.y - thing.height * 0.3) * hits - (box.height * 0.75 - thing.height * 0.3) * softly(off);
    made.x = x + ends.aside * off;
    made.turn = 200 * off;
    made.opacity *= 1 - part(now, falls + 230, 50);
  } else {
    made.y = y + up + (ends.y - up) * drops;
    made.scaleX *= 1 + (ends.scaleX - 1) * drops;
    made.scaleY *= 1 + (ends.scaleY - 1) * drops;
    if (ends.how === 'lies') made.opacity *= 1 - part(now, intoMs - 45, 40);
  }
  return {
    dim: 0.35 * part(now, 0, comes) * (1 - part(now, intoMs - 120, 120)),
    box: { x, y, scale, opacity: 1 - part(now, comes + 200, 150), lid },
    thing: made,
  };
}

/** The lid of the box, which turns around its left edge. */
export function lidMatrix(width: number, degrees: number): Matrix {
  'worklet';
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / 700, 0, 0, 0, 1];
  return atOneDepth(times(eye, times(move(-width / 2, 0, 0), times(turnY(-degrees), move(width / 2, 0, 0)))));
}
