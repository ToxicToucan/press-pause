/** A box held up in front of the shelves, which a finger can turn and open. */

import { useEffect, useRef, type PropsWithChildren, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Moving, {
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  backMatrix,
  boxMatrix,
  isSeen,
  laidFlat,
  lidMatrix,
  closeUpScale,
  sideMatrix,
  sideSize,
  stances,
  upClose,
  type BoxSize,
  type Matrix,
  type Stance,
} from '@/domain/shelves/bookcase';
import { boxKinds, type BoxKind } from '@/domain/shelves/box-kinds';
import { atOneDepth } from '@/domain/shelves/opening-case';
import type { Pose } from '@/domain/shelves/shelf';
import { isMotionReduced } from '@/state/haptics';

import { AppText } from '@/components/ui/app-text';
import { isWeb, SideArt, type BoxLooks } from './box';
import { frontOf } from './front-layouts';
import { Inside } from './disc-and-cartridge';
import { RedrawMargin, longestFrame, stepSeconds, type Point } from './moving-box';
import type { CasedBack } from './opening-case';
import { BoxZoom, useLetters } from './zoom';

/**
 * How a finger holds the box: turned and tipped by so many degrees from its rest, and its lid open or shut.
 * `pull` is how far it is pulled down, and `slide` how far to the side.
 */
export type Grip = { turn: number; tip: number; lid: number; isHeld: boolean; pull: number; slide: number };
export const atRest: Grip = { turn: 0, tip: 0, lid: 0, isHeld: false, pull: 0, slide: 0 };

/** Its front is held up a little turned, so it is always a box. Open, it faces the player more. */
export const restYaw = (lid: number) => {
  'worklet';
  return 28 - 14 * lid;
};
/** Where the box is while it is held up, how much larger than on its shelf, and how far it goes aside for its lid. */
export type HeldUp = { middle: Point; size: number; openSize: number };
/** How far to the right an open one stands, in widths of the box. */
export const asideFor = 0.41;

type Props = PropsWithChildren<{
  looks: BoxLooks;
  size: BoxSize;
  /** So many times as large its sides are laid out. */
  zoom: number;
  pose: Pose;
  /** The middle of its place on the shelf, on the page. */
  start: Point;
  view: 'front' | 'back';
  grip: SharedValue<Grip>;
  heldUp: HeldUp;
  /** Its lid was open, so what is in it has to be drawn. */
  hasInside: boolean;
  /** The disc or cartridge is out, in the player's hand. */
  isEmpty: boolean;
  manual: CaseManual | null;
  /** Its back comes in from the left (-1) or the right (1), instead of off its shelf. */
  enters?: 1 | -1;
  /** On its way back it makes room for the next one, and goes out to the other side. */
  leaves?: 1 | -1;
  /** Where its back ends up. */
  page: { x: number; y: number; width: number; height: number };
  /** On its way back: the middle of its place, or false when that is out of sight. */
  home: Point | false | null;
  onHome: () => void;
  /** Something over the page behind it, which gets darker as it comes closer. */
  shade: (style: ViewStyle) => ReactNode;
  /** While its case opens or shuts, the back goes where the lid of that is. */
  cased: SharedValue<CasedBack>;
  /** Behind the back, from its middle: the case. */
  behind?: ReactNode;
}>;

const walls = ['side', 'top', 'bottom', 'spine'] as const;
type Part = (typeof walls)[number] | 'tray' | 'lid' | 'inside';

/** One flat piece of the box, laid over its middle and moved into its place. */
function Piece({
  part,
  size,
  zoom,
  stance,
  lid,
  children,
}: PropsWithChildren<{
  part: Part;
  size: BoxSize;
  zoom: number;
  stance: SharedValue<Stance>;
  lid: SharedValue<number>;
}>) {
  const { width, height } =
    part === 'bottom'
      ? sideSize('top', size)
      : part === 'side' || part === 'top' || part === 'spine'
        ? sideSize(part, size)
        : size;
  const place = useAnimatedStyle(() => {
    const box = boxMatrix(size, stance.get(), zoom);
    const open = lid.get();
    const isLid = part === 'lid' || part === 'inside';
    const matrix = isLid
      ? lidMatrix(box, size, open, part === 'inside')
      : sideMatrix(box, part === 'tray' ? 'front' : part, size);
    // Behind a shut lid there is nothing to see.
    const isOut = (part === 'tray' || part === 'inside') && open < 0.004;
    return {
      opacity: !isOut && isSeen(matrix, zoom) ? 1 : 0,
      transform: asTransform(atOneDepth(matrix)),
    } as unknown as ViewStyle;
  });
  return (
    <Moving.View style={[{ position: 'absolute', width, height, left: -width / 2, top: -height / 2 }, place]}>
      {children}
    </Moving.View>
  );
}
const asTransform = (matrix: Matrix) => {
  'worklet';
  return [isWeb ? { matrix3d: matrix } : { matrix }];
};

/** How large what is in the tray can be. */
export const trayRoom = (size: BoxSize, zoom = 1) => Math.min(size.width, size.height) - 18 * zoom;

/** What one sees under the lid: a tray with the disc or cartridge in it. */
function Tray({
  looks,
  size,
  zoom,
  isEmpty,
}: {
  looks: BoxLooks;
  size: BoxSize;
  zoom: number;
  isEmpty: boolean;
}) {
  const kind: BoxKind = boxKinds[looks.kind];
  const wall = frontOf(looks.joke)?.shell ?? looks.colors[3];
  const across = trayRoom(size, zoom);
  return (
    <View style={[styles.fill, { padding: 3 * zoom, backgroundColor: wall }]}>
      <View style={[styles.fill, styles.tray, { boxShadow: `inset 0 0 ${8 * zoom}px rgba(0, 0, 0, 0.7)` }]}>
        <View style={{ width: across, height: across }}>
          {!isEmpty && <Inside holds={kind.holds} picture={looks.picture} disc={looks.joke?.disc} />}
        </View>
      </View>
    </View>
  );
}

/** Lower than this a booklet has small letters. */
const shortBox = 100;

/** The game's manual in its case. `cover` is its first page, when it is a PDF. */
export type CaseManual = { cover: string | null };

/** The room of the booklet in the lid, as a part of the lid. */
export const bookletPart = { width: 0.84, height: 0.86 };

/** The inside of the lid, with the booklet in it: the manual, or a leaflet without one. */
function InsideLid({
  looks,
  size,
  zoom,
  manual,
}: {
  looks: BoxLooks;
  size: BoxSize;
  zoom: number;
  manual: CaseManual | null;
}) {
  const letters = useLetters();
  const [line, small] = [size.height / zoom < shortBox ? 12 : 17, 12];
  // About eleven letters fit on a line. The slogan gets what the edges, the title and the gap leave.
  const left = Math.floor(
    (size.height / zoom - 26 - line * Math.min(3, Math.ceil(looks.title.length / 11))) / small,
  );
  const wall = frontOf(looks.joke)?.shell ?? looks.colors[3];
  const still = { accessible: false, maxFontSizeMultiplier: 1 } as const;
  if (manual) {
    return (
      <View style={[styles.fill, { padding: 6 * zoom, backgroundColor: wall }]}>
        <View style={[styles.fill, styles.booklet]}>
          {manual.cover ? (
            <Image source={{ uri: manual.cover }} resizeMode="cover" style={styles.fill} />
          ) : (
            <>
              <View style={styles.art}>{looks.picture}</View>
              <View style={{ padding: 4 * zoom }}>
                <AppText {...still} variant="small" numberOfLines={1} style={[styles.ink, letters(line)]}>
                  Manual
                </AppText>
              </View>
            </>
          )}
          {/* Its fold, on the side where it is held together. */}
          <View style={[styles.fold, { width: 2 * zoom }]} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.fill, { padding: 6 * zoom, backgroundColor: wall }]}>
      <View style={[styles.fill, styles.booklet, { padding: 5 * zoom, gap: 4 * zoom }]}>
        <AppText
          {...still}
          variant="small"
          numberOfLines={3}
          style={[styles.ink, line === small ? letters(small, 10) : letters(line)]}>
          {looks.title}
        </AppText>
        {looks.joke && left > 0 && (
          <AppText
            {...still}
            variant="small"
            numberOfLines={Math.min(4, left)}
            style={[styles.ink, letters(12, 10)]}>
            {looks.joke.slogan}
          </AppText>
        )}
      </View>
    </View>
  );
}

/**
 * A box that comes off its shelf and is held up, front first. A finger turns it any way and it stays like
 * that, and its lid opens. Then its back comes around and up close, until that is the whole page.
 * `children` is what is on the back, laid out at that size. Every movement goes on from where the box is,
 * so all of them can be interrupted.
 */
export function UpCloseBox({
  looks,
  size: own,
  zoom,
  pose,
  start,
  view,
  grip,
  heldUp,
  hasInside,
  isEmpty,
  manual,
  enters,
  leaves,
  page,
  home,
  onHome,
  shade,
  cased,
  behind,
  children,
}: Props) {
  const calm = isMotionReduced();
  const size = { width: own.width * zoom, height: own.height * zoom, depth: own.depth * zoom };
  const middle = { x: page.x + page.width / 2, y: page.y + page.height / 2 };
  // How much larger than on its shelf. The back is nearer, which already makes it a little larger.
  const near = closeUpScale(own);
  const grown = { x: page.width / own.width / near, y: page.height / own.height / near };
  const stance = useSharedValue<Stance>(enters ? upClose : stances[pose]);
  const lid = useSharedValue(0);
  const at = useSharedValue(
    enters
      ? { x: middle.x + enters * page.width, y: middle.y, wide: grown.x, tall: grown.y, dark: 0, shown: 1 }
      : { ...start, wide: 1, tall: 1, dark: 0, shown: 1 },
  );
  const speed = useSharedValue({
    x: 0,
    y: enters ? 0 : -260,
    yaw: 0,
    roll: 0,
    lean: enters ? 0 : 50,
    tip: 0,
    lid: 0,
    wide: 0,
    tall: 0,
    time: 0,
    isDone: false,
    /** How far the finger had pulled it a moment ago. */
    pull: 0,
    slide: 0,
  });
  const isHome = home !== null;
  const isLost = home === false && !leaves;
  /** Out of the way it goes as it is, without turning. */
  const isFlat = isHome && leaves !== undefined;
  const isBack = view === 'back';
  const rests = stances[pose];
  const comesFlat = useRef(enters !== undefined);
  // It goes on turning the way it did, and never the long way around.
  useEffect(() => {
    if (isFlat) return;
    if (comesFlat.current) return void (comesFlat.current = false);
    const now = stance.get();
    if (isHome) stance.set({ ...now, yaw: now.yaw - 360 * Math.round((now.yaw - rests.yaw) / 360) });
    else if (isBack) stance.set({ ...now, yaw: ((now.yaw % 360) + 360) % 360 });
    else if (now.yaw > 90) stance.set({ ...now, yaw: now.yaw - 360 });
    if (!calm && !isHome) speed.set({ ...speed.get(), yaw: speed.get().yaw + 160 });
  }, [isBack, isHome, isFlat, calm, stance, speed, rests]);
  const { width } = own;
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const v = { ...speed.get() };
    if (v.isDone) return;
    const now = { ...at.get() };
    const held = { ...stance.get() };
    const hand = grip.get();
    let open = lid.get();
    const frame = Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000);
    const opensTo = isHome || isBack ? 0 : hand.lid;
    // Pulled down it gets smaller, as if it went back already.
    const shrinks = 1 - Math.min(0.45, hand.pull / 900);
    const large = (heldUp.size + (heldUp.openSize - heldUp.size) * opensTo) * shrinks;
    const away = leaves ? middle.x - leaves * page.width * 1.06 : middle.x;
    const goal = {
      x: isHome
        ? home
          ? home.x
          : away
        : isBack
          ? middle.x + hand.slide
          : heldUp.middle.x + width * large * asideFor * opensTo,
      y: isHome
        ? home
          ? home.y - 10
          : middle.y + (isFlat ? 0 : 60)
        : (isBack ? middle.y : heldUp.middle.y) + hand.pull,
      yaw: isHome && !isFlat ? rests.yaw : isBack ? upClose.yaw : restYaw(opensTo) + hand.turn,
      tip: isHome && !isFlat ? rests.tip : isBack ? upClose.tip : hand.tip,
      roll: isHome && !isFlat ? rests.roll : 0,
      wide: isHome && !isFlat ? 1 : isBack ? grown.x * shrinks : large,
      tall: isHome && !isFlat ? 1 : isBack ? grown.y * shrinks : large,
      dark: isHome ? 0 : (isBack ? 0.7 : 0.92) * (1 - Math.min(0.6, hand.pull / 400)),
    };
    const follows = hand.isHeld && !isHome && !isBack;
    if (calm) {
      Object.assign(now, { x: goal.x, y: goal.y, wide: goal.wide, tall: goal.tall, dark: goal.dark });
      Object.assign(held, { yaw: goal.yaw, tip: goal.tip, roll: goal.roll, lean: 0 });
      open = opensTo;
      if (isHome) v.isDone = true;
    }
    // Right with the finger. Only what is let go swings back.
    if (hand.isHeld && !isHome && !calm) {
      now.x += hand.slide - v.slide;
      now.y += hand.pull - v.pull;
    }
    v.slide = hand.slide;
    v.pull = hand.pull;
    let left = calm ? 0 : frame;
    // Quick on the way, and soft at the end.
    const [pull, slow] = isHome ? [380, 36] : [460, 38];
    const [turns, brakes] = follows ? [1500, 74] : isHome ? [230, 28] : [380, 32];
    const [grows, eases] = isHome ? [300, 33] : [400, 35];
    const [swings, stops] = opensTo ? [210, 20] : [isHome ? 700 : 420, isHome ? 50 : 40];
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
      v.x += ((goal.x - now.x) * pull - slow * v.x) * dt;
      now.x += v.x * dt;
      v.y += ((goal.y - now.y) * pull - slow * v.y) * dt;
      now.y += v.y * dt;
      v.yaw += ((goal.yaw - held.yaw) * turns - brakes * v.yaw) * dt;
      held.yaw += v.yaw * dt;
      v.tip += ((goal.tip - held.tip) * turns - brakes * v.tip) * dt;
      held.tip += v.tip * dt;
      v.roll += ((goal.roll - held.roll) * 220 - 26 * v.roll) * dt;
      held.roll += v.roll * dt;
      v.lean += (-held.lean * 190 - 17 * v.lean) * dt;
      held.lean += v.lean * dt;
      v.wide += ((goal.wide - now.wide) * grows - eases * v.wide) * dt;
      now.wide += v.wide * dt;
      v.tall += ((goal.tall - now.tall) * grows - eases * v.tall) * dt;
      now.tall += v.tall * dt;
      v.lid += ((opensTo - open) * swings - stops * v.lid) * dt;
      open += v.lid * dt;
      if (open < 0) {
        open = 0;
        v.lid = 0;
      }
    }
    if (!calm) now.dark += (goal.dark - now.dark) * (1 - Math.exp(-14 * frame));
    const off = Math.hypot(goal.x - now.x, goal.y - now.y);
    if (isHome) {
      v.time += frame;
      if (isLost) now.shown = Math.max(0, now.shown - frame * 5);
      const isThere = isFlat ? off < 8 : off < 3 && Math.abs(goal.yaw - held.yaw) < 4 && now.wide < 1.08;
      if (isLost ? now.shown === 0 : isThere || v.time > 0.6) v.isDone = true;
    } else if (
      isBack &&
      !hand.isHeld &&
      off + Math.abs(goal.yaw - held.yaw) + Math.abs(goal.tip - held.tip) < 0.4 &&
      Math.abs(goal.wide - now.wide) + Math.abs(goal.tall - now.tall) < 0.006 &&
      Math.hypot(v.x, v.y) + Math.abs(v.yaw) < 2
    ) {
      // Exactly flat, so its letters and buttons are where they seem to be.
      Object.assign(now, { x: goal.x, y: goal.y, wide: goal.wide, tall: goal.tall });
      Object.assign(held, upClose);
      Object.assign(v, { x: 0, y: 0, yaw: 0, roll: 0, lean: 0, tip: 0, wide: 0, tall: 0 });
    }
    at.set(now);
    stance.set(held);
    lid.set(open);
    speed.set(v);
    if (v.isDone) scheduleOnRN(onHome);
  });
  const place = useAnimatedStyle(() => {
    const now = at.get();
    if (cased.get())
      return {
        opacity: 1,
        transform: [{ translateX: middle.x }, { translateY: middle.y }, { scaleX: 1 }, { scaleY: 1 }],
      };
    return {
      opacity: now.shown,
      transform: [
        { translateX: now.x },
        { translateY: now.y },
        { scaleX: now.wide / zoom },
        { scaleY: now.tall / zoom },
      ],
    };
  });
  const dark = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(0.92, at.get().dark)) }));
  const sidesShown = useAnimatedStyle(() => ({ opacity: cased.get() ? 0 : 1 }));
  const back = useAnimatedStyle(() => {
    const cover = cased.get();
    if (cover)
      return { opacity: cover.opacity, transform: asTransform(cover.matrix) } as unknown as ViewStyle;
    const now = stance.get();
    const matrix = backMatrix(boxMatrix(size, now, zoom), size, page);
    const isLaid =
      now.yaw === upClose.yaw &&
      now.roll === upClose.roll &&
      now.lean === upClose.lean &&
      now.tip === upClose.tip;
    return {
      opacity: isSeen(matrix, zoom) ? 1 : 0,
      transform: asTransform(isLaid ? laidFlat(matrix) : atOneDepth(matrix)),
    } as unknown as ViewStyle;
  });
  // A faint, soft light that goes with the turn. It is gone once the back is there.
  const light = useAnimatedStyle(() => {
    const turnedBy = Math.max(0, Math.min(1, (stance.get().yaw - 90) / 85));
    return {
      opacity: 4 * turnedBy * (1 - turnedBy),
      transform: [{ translateX: page.width * (turnedBy * 1.1 - 0.35) }, { skewX: '-14deg' }],
    };
  });
  const touches = isHome || !isBack ? 'none' : 'box-none';
  const piece = { size, zoom, stance, lid };
  return (
    <>
      {shade(dark as ViewStyle)}
      <View pointerEvents="none" style={{ position: 'absolute', left: middle.x, top: middle.y }}>
        {behind}
      </View>
      {/* As large as its back, around the same middle: VoiceOver passes over what is in a view without a size. */}
      <Moving.View
        pointerEvents={touches}
        accessibilityElementsHidden={!isBack}
        importantForAccessibility={isBack ? 'auto' : 'no-hide-descendants'}
        style={[
          {
            position: 'absolute',
            left: -page.width / 2,
            top: -page.height / 2,
            width: page.width,
            height: page.height,
          },
          place,
        ]}>
        <View pointerEvents={touches} style={StyleSheet.absoluteFill}>
          <Moving.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: page.width / 2, top: page.height / 2 }, sidesShown]}>
            <BoxZoom value={zoom}>
              <RedrawMargin size={size} />
              {walls.map((part) => (
                <Piece key={part} part={part} {...piece}>
                  {part === 'bottom' ? (
                    <SideArt side="top" size={size} looks={looks} />
                  ) : (
                    <SideArt side={part} size={size} looks={looks} />
                  )}
                </Piece>
              ))}
              {hasInside && (
                <Piece part="tray" {...piece}>
                  <Tray looks={looks} size={size} zoom={zoom} isEmpty={isEmpty} />
                </Piece>
              )}
              <Piece part="lid" {...piece}>
                <SideArt side="front" size={size} looks={looks} />
              </Piece>
              {hasInside && (
                <Piece part="inside" {...piece}>
                  <InsideLid looks={looks} size={size} zoom={zoom} manual={manual} />
                </Piece>
              )}
            </BoxZoom>
          </Moving.View>
          <Moving.View
            pointerEvents={isHome || !isBack ? 'none' : 'auto'}
            style={[StyleSheet.absoluteFill, back]}>
            {children}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
              <Moving.View
                style={[
                  { position: 'absolute', left: 0, top: 0, bottom: 0, width: page.width * 0.4 },
                  light,
                ]}>
                {/* Each one lies in the one before it, which makes its sides soft. */}
                {[0, 14, 28].map((side) => (
                  <View
                    key={side}
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${side}%`,
                      right: `${side}%`,
                      backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    }}
                  />
                ))}
              </Moving.View>
            </View>
          </Moving.View>
        </View>
      </Moving.View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tray: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1a191e' },
  booklet: { overflow: 'hidden', backgroundColor: '#e9e3d2' },
  art: { flex: 1, overflow: 'hidden' },
  fold: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.25)' },
  ink: { color: '#26221c' },
});
