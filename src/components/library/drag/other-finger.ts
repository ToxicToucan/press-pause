/**
 * A second finger, while the first one carries a game. It moves the shelves, up and down or the one it
 * touches sideways, and a tap turns the game. What it does is settled once, so scrolling never turns
 * anything. Only when both fingers turn around each other, as on a knob, does the game turn with them.
 */

type Point = { x: number; y: number };

export type OtherFingerHost = {
  /** So many steps, back when it is less than 0. */
  turn: (steps: number) => void;
  /** The page goes so far, in so many milliseconds. */
  scroll: (distance: number, ms: number) => void;
  /** The shelf where that finger came down goes so far. */
  slide: (at: Point, distance: number, ms: number) => void;
};

/** A knob turns the game one step for each of these. */
const stepDegrees = 38;
/** From here on a finger scrolls, and is no tap any more. */
const scrollsAt = 14;
const tapMs = 350;
/** Fingers on a knob are close together, and both of them move. */
const knobReach = 190;
/** The page glides on a little after the finger, as it does without a game in the hand. */
const [glideTick, glideFades, fastest, slowest] = [16, 260, 3, 0.02];
/** A finger that rested this long before it left lets nothing glide. */
const restMs = 60;

const degrees = (from: Point, to: Point) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

export class OtherFinger {
  private down: {
    at: Point;
    /** Where the first finger was then. */
    base: Point;
    time: number;
    last: Point;
    lastTime: number;
    does: 'page' | 'shelf' | 'knob' | null;
    angle: number;
    turned: number;
    speed: number;
  } | null = null;
  private gliding: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly host: OtherFingerHost) {}

  /** A second finger came down while the first holds a game. */
  start(at: Point, base: Point) {
    this.stop();
    const time = Date.now();
    this.down = {
      at,
      base,
      time,
      last: at,
      lastTime: time,
      does: null,
      angle: degrees(base, at),
      turned: 0,
      speed: 0,
    };
  }

  /**
   * The second finger moved. Its first bit decides what it does: turn the game, slide the shelf or scroll
   * the page.
   */
  move(now: Point, base: Point) {
    const { down } = this;
    if (!down) return;
    const angle = degrees(base, now);
    // How much the angle changed, by the short way around. From 350 to 10 degrees is 20, not 340.
    const more = ((((angle - down.angle + 180) % 360) + 360) % 360) - 180;
    down.angle = angle;
    if (!down.does) {
      const [by, other] = [
        { x: now.x - down.at.x, y: now.y - down.at.y },
        { x: base.x - down.base.x, y: base.y - down.base.y },
      ];
      const [far, otherFar] = [Math.hypot(by.x, by.y), Math.hypot(other.x, other.y)];
      // Both fingers go around each other, as on a knob: they move in opposite ways and are close together.
      // If the first one stays still, the other one is scrolling.
      const isKnob =
        far >= 8 &&
        otherFar >= 5 &&
        otherFar > far * 0.35 &&
        by.x * other.x + by.y * other.y < -0.5 * far * otherFar &&
        Math.hypot(down.at.x - down.base.x, down.at.y - down.base.y) < knobReach;
      if (!isKnob && far < scrollsAt) return;
      down.does = isKnob ? 'knob' : Math.abs(by.x) > Math.abs(by.y) * 1.1 ? 'shelf' : 'page';
      down.last = now;
      down.lastTime = Date.now();
      return;
    }
    if (down.does === 'knob') {
      down.turned += more;
      while (Math.abs(down.turned) > stepDegrees) {
        const step = Math.sign(down.turned);
        down.turned -= step * stepDegrees;
        this.host.turn(step);
      }
      return;
    }
    const time = Date.now();
    const ms = Math.max(1, time - down.lastTime);
    const axis = down.does === 'page' ? 'y' : 'x';
    const distance = down.last[axis] - now[axis];
    // The first finger moved, and not this one.
    if (distance === 0) return;
    down.speed = down.speed * 0.5 + (0.5 * distance) / ms;
    down.last = now;
    down.lastTime = time;
    if (axis === 'y') this.host.scroll(distance, ms);
    else this.host.slide(down.at, distance, ms);
  }

  /** The second finger lifted. A tap turns the game one step, and after a fast swipe the page glides on. */
  end() {
    const { down } = this;
    this.down = null;
    if (!down) return;
    const now = Date.now();
    if (!down.does) {
      if (now - down.time < tapMs) this.host.turn(1);
      return;
    }
    if (down.does === 'knob' || now - down.lastTime > restMs) return;
    let speed = Math.max(-fastest, Math.min(fastest, down.speed));
    const { at, does } = down;
    this.gliding = setInterval(() => {
      if (Math.abs(speed) < slowest) return this.stop();
      const distance = speed * glideTick;
      if (does === 'page') this.host.scroll(distance, glideTick);
      else this.host.slide(at, distance, glideTick);
      // Gets slower by the same share each time, which is how scrolling on a phone feels.
      speed *= Math.exp(-glideTick / glideFades);
    }, glideTick);
  }

  /** Nothing is held any more, or another finger comes down. */
  stop() {
    this.down = null;
    clearInterval(this.gliding);
  }
}
