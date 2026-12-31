/**
 * A map that can be pinched, dragged and tapped. The picture keeps its size and only its transform
 * changes, because the phone would have to decode it again otherwise.
 */

import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import {
  Image,
  PixelRatio,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewInstance,
} from 'react-native';

import { firstPart, followGrowth, sizeOn, writeCanvas, type Canvas } from '@/domain/maps/canvas';
import { stampReach, type Drawing, type Grid } from '@/domain/maps/drawing';
import { floorOf, mapOn } from '@/domain/maps/floors';
import {
  fit,
  moveView,
  placeMap,
  pointOf,
  readSheet,
  spotAt,
  spotUnder,
  startView,
  turnView,
  type GameMap,
  type MapLayout,
  type MapView as Where,
  type Spot,
} from '@/domain/maps/map';
import { photoCode, type Size } from '@/domain/pictures/picture';
import { usePhoto, type ShownPhoto } from '@/state/pictures/photos';
import { buzz, isMotionReduced } from '@/state/haptics';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { MapLabels } from './map-labels';
import { MapLayers } from './map-layers';
import { PinButton, PinDrop, PinMark, underPage, type PinIcon, type ShownPin } from './map-pin';
import type { Bin } from '@/components/touch/trash-bin';

type PictureProps = {
  photo: ShownPhoto;
  canvas: Canvas | null;
  /** Where the whole map is. */
  layout: MapLayout;
  isFaint: boolean;
};

/**
 * The picture keeps one size and is only scaled as it is drawn. Giving it a new
 * size would make iOS decode it again at every step of a pinch.
 */
function MapPicture({ photo, canvas, isFaint, ...props }: PictureProps) {
  // On a map that grew it is only a part of it.
  const part = canvas ? firstPart(canvas) : { x: 0, y: 0, width: 1, height: 1 };
  const { turn = 0 } = props.layout;
  const corner = pointOf(props.layout, part);
  const shown = part.width * props.layout.width;
  const width = photo.width / PixelRatio.get();
  const height = photo.height / PixelRatio.get();
  return (
    <Image
      accessible={false}
      source={{ uri: photo.uri }}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        opacity: isFaint ? 0.3 : 1,
        transformOrigin: [0, 0, 0],
        transform: [
          { translateX: corner.x },
          { translateY: corner.y },
          { rotate: `${turn}deg` },
          { scale: shown / width },
        ],
      }}
    />
  );
}

/** The picture of a map, and how large the whole map is with it or without. */
export function useGround(pictureId: string | null, canvas: Canvas | null = null) {
  const blank = readSheet(pictureId);
  const photo = usePhoto(pictureId === null || blank ? null : photoCode(pictureId));
  const natural = blank ?? photo;
  return { photo: blank ? null : photo, size: natural && sizeOn(natural, canvas), isSheet: blank !== null };
}

/** What one finger does in place of moving the map. Two fingers still move it. */
export type FingerTool = {
  /** Shows the squares it snaps to. */
  grid?: Grid;
  /** `wide` is how much further a finger reaches, because the squares are small on the screen. */
  start: (spot: Spot, wide: number) => void;
  move: (spot: Spot) => void;
  end: () => void;
  /** A second finger came down, so the first one wasn't meant. */
  cancel: () => void;
  /** Does it in the middle of the screen, for VoiceOver, where nothing can be dragged. */
  middle: { label: string; act: (spot: Spot) => void } | null;
};

const hereFacts = { label: 'You are here', what: '', about: '', icon: 'here', done: false } as const;

const wholeMap: Where = { x: 0.5, y: 0.5, zoom: 1 };

/** How far past the edge counts, as a part of the map. */
const past = 0.4;
/** How near a finger has to be to what it means, in points of the screen. */
const fingerReach = 18;
/** Moving less than this is still a tap or a hold. */
const slack = 8;
const holdFor = 450;
/** A quarter of a second. */
const slideSteps = 15;
const step = 60;
const moves = {
  left: { label: 'Move left', by: { x: step, y: 0, scale: 1 } },
  right: { label: 'Move right', by: { x: -step, y: 0, scale: 1 } },
  up: { label: 'Move up', by: { x: 0, y: step, scale: 1 } },
  down: { label: 'Move down', by: { x: 0, y: -step, scale: 1 } },
  in: { label: 'Zoom in', by: { x: 0, y: 0, scale: 1.5 } },
  out: { label: 'Zoom out', by: { x: 0, y: 0, scale: 1 / 1.5 } },
};

/** Where the fingers are: their middle, and how far apart two of them are. */
function read({ nativeEvent: { touches } }: GestureResponderEvent) {
  const [a, b = a] = touches;
  return {
    count: touches.length,
    x: (a.pageX + b.pageX) / 2,
    y: (a.pageY + b.pageY) / 2,
    apart: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
  };
}
/** A selected pin with a little room above it. */
const pinRoom = 56;

type Fingers = ReturnType<typeof read>;

type Props = {
  map: Pick<GameMap, 'pictureId' | 'name' | 'drawing' | 'fog' | 'here' | 'offLayers' | 'canvas'> & {
    turn: number;
  };
  /** Another floor to draw after, which shows through. */
  ghost?: Drawing | null;
  /** Null until they are loaded. Those on another floor than this one stay away. */
  floor?: number | null;
  pins: ShownPin[] | null;
  selected: string | null;
  /** How far down a card at the top reaches, which the selected pin has to stay clear of. */
  covered?: number;
  /** Undefined until the map is on the screen for the first time. */
  view: Where | undefined;
  onView: (view: Where) => void;
  /** What to start around. */
  focus?: Spot;
  /** Shows this in the middle, for picking a spot by moving the map under it. */
  aim?: PinIcon | null;
  /** `isLow` is true when the pin is in the lower half, where a window would cover it. */
  onPin: (pin: ShownPin | null, isLow: boolean) => void;
  onHold: (spot: Spot, wide: number, isLow: boolean) => void;
  /** A tap beside the pins. */
  onTap: (spot: Spot, isLow: boolean, wide: number) => void;
  /** The marker for where the player is was tapped, or dragged somewhere else. */
  onHere: () => void;
  onMoveHere: (to: Spot) => void;
  /** A pin was dragged somewhere else. */
  onMovePin: (pin: ShownPin, to: Spot) => void;
  /** A pin went in the trash bin, or the marker for null. The page draws the bin. */
  onTakeOff?: (pin: ShownPin | null) => void;
  bin?: Bin;
  tool?: FingerTool | null;
  /** For a page that has its own zoom buttons beside the map. The map then has none on it. */
  zoom?: Ref<MapZoom>;
};

export type MapZoom = { in: () => void; out: () => void };

/** A map to drag with one finger, zoom with two, and hold for a new pin. */
export function MapView(props: Props) {
  const {
    map,
    ghost,
    floor = null,
    pins,
    selected,
    view,
    onView,
    focus,
    aim = null,
    tool = null,
    zoom,
  } = props;
  const { covered = 0 } = props;
  const { onPin, onHold, onTap, onHere, onMoveHere, onMovePin, onTakeOff, bin } = props;
  const aiming = aim !== null;
  const styles = useStyles(makeStyles);
  const { photo, size, isSheet } = useGround(map.pictureId, map.canvas);
  const [box, setBox] = useState<Size | null>(null);
  const area = useRef<ViewInstance>(null);
  /** Where the map's corner is on the screen, to find the spot between two fingers. */
  const corner = useRef({ x: 0, y: 0 });
  const gesture = useRef<{ fingers: Fingers; view: Where; isTap: boolean; isOver: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A sheet shows whole, because its edges are where the drawing ends.
  const [turn, setTurn] = useState(map.turn);
  const start = isSheet && !focus ? wholeMap : size && box && startView(size, box, focus, turn);
  const now: Where | null = size && box && start ? { ...(view ?? start), turn } : null;
  const layout = size && box && now && placeMap(size, box, now, aiming);

  const across = map.drawing?.across ?? tool?.grid?.across ?? 1;
  const wide = layout ? Math.max(1, fingerReach / (stampReach * (layout.width / across))) : 1;

  // Those that were there when the map opened don't fall into place, only what comes later.
  const [first, setFirst] = useState<string[] | null>(null);
  if (!first && pins && layout) setFirst(pins.map(({ id }) => id));

  // The page has to know which spot is in the middle, also when the map was never moved.
  useEffect(() => {
    if (aiming && !view && now) onView(now);
  });

  // A map that grew stays where it is on the screen, then slides a little to show what is new.
  const last = useRef({ canvas: map.canvas, size, view: now });
  const sliding = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(sliding.current), []);
  function slideTo(from: Where, to: Where) {
    clearTimeout(sliding.current);
    const steps = isMotionReduced() ? 1 : slideSteps;
    const slide = (done: number) => {
      const part = 1 - (1 - done / steps) ** 2;
      onView({
        zoom: to.zoom,
        x: from.x + (to.x - from.x) * part,
        y: from.y + (to.y - from.y) * part,
      });
      if (done < steps) sliding.current = setTimeout(() => slide(done + 1), 16);
    };
    slide(1);
  }
  useLayoutEffect(() => {
    const old = last.current;
    last.current = { canvas: map.canvas, size, view: now };
    if (!map.canvas || !size || !box || !old.size || !old.view) return;
    if (old.canvas && writeCanvas(old.canvas) === writeCanvas(map.canvas)) return;
    const { still, next } = followGrowth(old.view, old.canvas, map.canvas, {
      before: fit(old.size, box, turn),
      after: fit(size, box, turn),
    });
    onView(still);
    slideTo(still, next);
  });

  // Slides out from under a card at the top. It stays where it is once a finger moves it.
  useEffect(() => {
    const pin = pins?.find(({ id }) => id === selected);
    if (!covered || !pin || !size || !box || !now || !layout) return;
    const under = covered + pinRoom - pointOf(layout, pin).y;
    if (under > 0) slideTo(now, moveView(size, box, now, { x: 0, y: under, scale: 1 }));
    // Only when the card comes up or gets taller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered, selected]);

  // It turns on the screen, the short way round, so nobody loses track of where they were.
  const turning = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (turn === map.turn) return;
    const by = ((((map.turn - turn + 180) % 360) + 360) % 360) - 180;
    const from = view && { ...view, turn };
    const steps = isMotionReduced() ? 1 : slideSteps;
    const step = (done: number) => {
      const next = done < steps ? turn + by * (1 - (1 - done / steps) ** 2) : map.turn;
      setTurn(next);
      if (from && size && box) onView(turnView(size, box, from, next));
      if (done < steps) turning.current = setTimeout(() => step(done + 1), 16);
    };
    turning.current = setTimeout(() => step(1), 0);
    return () => clearTimeout(turning.current);
    // Only when it is turned, and not at each step on the way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.turn]);

  function onLayout({ nativeEvent }: LayoutChangeEvent) {
    const { width, height } = nativeEvent.layout;
    if (width > 0 && height > 0) setBox({ width, height });
    area.current?.measureInWindow((x, y) => {
      corner.current = { x: x || 0, y: y || 0 };
    });
  }

  const inBox = ({ x, y }: { x: number; y: number }) => ({
    x: x - corner.current.x,
    y: y - corner.current.y,
  });

  const nearest = (point: { x: number; y: number }): Spot | null => {
    if (!layout) return null;
    const { x, y } = spotUnder(layout, inBox(point));
    // A map can grow, so the finger can go a little past its edge.
    const keep = (value: number) => Math.min(1 + past, Math.max(-past, value));
    return { x: keep(x), y: keep(y) };
  };

  /** A finger went down, or one more did. */
  function begin(event: GestureResponderEvent) {
    clearTimeout(timer.current);
    clearTimeout(sliding.current);
    if (!now || !layout || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    gesture.current = { fingers, view: now, isTap: fingers.count === 1, isOver: false };
    if (tool) {
      const spot = nearest(fingers);
      if (fingers.count === 1 && spot) tool.start(spot, wide);
      return;
    }
    if (aiming || fingers.count > 1) return;
    timer.current = setTimeout(() => {
      const spot = spotAt(layout, inBox(fingers));
      if (!gesture.current?.isTap || !spot) return;
      // The finger is still down, and moving it now shouldn't move the map.
      gesture.current.isOver = true;
      buzz('hold');
      onHold(spot, wide, inBox(fingers).y > box.height / 2);
    }, holdFor);
  }

  /** One finger drags the map or uses the tool, and two zoom. */
  function move(event: GestureResponderEvent) {
    if (!size || !box || !now || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    const from = gesture.current;
    // A finger more or less starts over from here, so nothing jumps.
    if (!from || from.fingers.count !== fingers.count) {
      clearTimeout(timer.current);
      if (tool && from?.fingers.count === 1) tool.cancel();
      gesture.current = { fingers, view: now, isTap: false, isOver: from?.isOver ?? Boolean(tool) };
      return;
    }
    if (tool && fingers.count === 1) {
      const spot = nearest(fingers);
      // One finger left over after moving the map draws nothing.
      if (from.isTap && spot) tool.move(spot);
      return;
    }
    if (from.isOver) return;
    const [x, y] = [fingers.x - from.fingers.x, fingers.y - from.fingers.y];
    if (from.isTap && Math.hypot(x, y) < slack) return;
    clearTimeout(timer.current);
    from.isTap = false;
    const scale = from.fingers.apart > 0 ? fingers.apart / from.fingers.apart : 1;
    onView(moveView(size, box, from.view, { x, y, scale, at: inBox(from.fingers) }, aiming));
  }

  function end() {
    clearTimeout(timer.current);
    if (tool) {
      if (gesture.current?.isTap) tool.end();
    } else if (gesture.current?.isTap && !gesture.current.isOver && !aiming) {
      const spot = layout && spotAt(layout, inBox(gesture.current.fingers));
      onPin(null, false);
      if (spot && layout && box) onTap(spot, pointOf(layout, spot).y > box.height / 2, wide);
    }
    gesture.current = null;
  }

  /** Where something dragged this far lands, or null past the edge. */
  const landing = (from: Spot, by: { x: number; y: number }): Spot | null => {
    if (!layout) return null;
    const { x, y } = pointOf(layout, from);
    return spotAt(layout, { x: x + by.x, y: y + by.y });
  };

  const nudge = (by: { x: number; y: number; scale: number }) => {
    if (size && box && now) onView(moveView(size, box, now, by, aiming));
  };
  useImperativeHandle(zoom, () => ({ in: () => nudge(moves.in.by), out: () => nudge(moves.out.by) }));

  return (
    <View ref={area} style={styles.area} onLayout={onLayout}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Map: ${map.name}`}
        accessibilityHint={aiming ? 'The new spot is in the middle' : undefined}
        accessibilityActions={[
          ...(tool?.middle ? [{ name: 'middle', label: tool.middle.label }] : []),
          ...Object.entries(moves).map(([action, { label }]) => ({ name: action, label })),
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'middle' && now) tool?.middle?.act(now);
          const chosen = moves[actionName as keyof typeof moves];
          if (chosen) nudge(chosen.by);
        }}
        testID="map"
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={begin}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={() => {
          clearTimeout(timer.current);
          if (tool && gesture.current?.isTap) tool.cancel();
          gesture.current = null;
        }}
        style={StyleSheet.absoluteFill}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {photo && layout && !map.offLayers.includes('picture') && (
            <MapPicture
              canvas={map.canvas}
              photo={photo}
              layout={layout}
              isFaint={map.offLayers.includes('faint')}
            />
          )}
          {layout && box && (
            <MapLayers
              box={box}
              layout={layout}
              isSheet={isSheet || map.offLayers.includes('picture')}
              drawing={map.drawing}
              ghost={ghost}
              off={map.offLayers}
              fog={map.fog}
              grid={tool?.grid}
            />
          )}
        </View>
      </View>
      {layout && <MapLabels map={map} layout={layout} isDrawing={Boolean(tool?.grid)} />}
      {size === null && <AppText style={styles.missing}>The picture is missing.</AppText>}
      {layout &&
        box &&
        !map.offLayers.includes('pins') &&
        pins?.map((pin) => {
          if (floor !== null && floorOf(pin) !== floor) return null;
          const point = pointOf(layout, pin);
          const inside =
            aiming || tool ? (
              <PinMark {...point} icon={pin.facts.icon} done={pin.facts.done} />
            ) : (
              <PinButton
                pin={pin}
                {...point}
                selected={pin.id === selected}
                onPress={() => onPin(pin, point.y > box.height / 2)}
                bin={bin}
                onTakeOff={() => onTakeOff?.(pin)}
                onMove={(by) => {
                  const to = landing(pin, by);
                  if (to) onMovePin(pin, to);
                }}
              />
            );
          return (
            <PinDrop
              key={pin.id}
              isNew={first !== null && !first.includes(pin.id)}
              wait={tool ? 0 : underPage}
              selected={pin.id === selected}>
              {inside}
            </PinDrop>
          );
        })}
      {layout &&
        map.here &&
        aim !== 'here' &&
        (tool || aiming ? (
          <PinMark {...pointOf(layout, map.here)} icon="here" selected />
        ) : (
          <PinButton
            pin={{ ...map.here, facts: hereFacts }}
            {...pointOf(layout, map.here)}
            selected
            onPress={onHere}
            bin={bin}
            onTakeOff={() => onTakeOff?.(null)}
            onMove={(by) => {
              const to = map.here && landing(map.here, by);
              if (to) onMoveHere(to);
            }}
          />
        ))}
      {aim && box && <PinMark x={box.width / 2} y={box.height / 2} icon={aim} selected />}
      {/* While drawing they would cover a corner of the map, and two fingers do the same. */}
      {!tool && !zoom && (
        <View style={styles.zoom}>
          <Button
            label="+"
            kind="quiet"
            small
            accessibilityLabel="Zoom in"
            onPress={() => nudge(moves.in.by)}
          />
          <Button
            label="-"
            kind="quiet"
            small
            accessibilityLabel="Zoom out"
            onPress={() => nudge(moves.out.by)}
          />
        </View>
      )}
    </View>
  );
}

/** On a small map with smaller squares than this, words would only be in the way. */
const leastSquare = 7;

type PeekProps = {
  map: Pick<GameMap, 'pictureId' | 'drawing' | 'fog' | 'here' | 'offLayers' | 'canvas' | 'turn'>;
  /** A new picture that isn't saved yet, shown in place of the map's own. */
  picture?: ShownPhoto | null;
  pins?: ShownPin[];
  /** Shows the map around this spot, with a pin on it. Without one the whole map shows. */
  at?: Spot;
  icon?: ShownPin['facts']['icon'];
  /** The one to show of a map with more than one. All of them for null, and that of `at` without it. */
  floor?: number | null;
  height: number;
};

/** A map to look at, without anything to touch. */
export function MapPeek({ picture, at, icon = 'manage', height, ...props }: PeekProps) {
  const { floor = at ? floorOf(at) : null } = props;
  const map = useMemo(() => mapOn(props.map, floor), [props.map, floor]);
  const pins = (props.pins ?? []).filter((pin) => floor === null || floorOf(pin) === floor);
  const styles = useStyles(makeStyles);
  const ground = useGround(picture ? null : map.pictureId, map.canvas);
  const photo = picture ?? ground.photo;
  const size = picture ? sizeOn(picture, map.canvas) : ground.size;
  const offPicture = !picture && map.offLayers.includes('picture');
  const [box, setBox] = useState<Size | null>(null);
  const turn = picture ? 0 : map.turn;
  // Under a tab that isn't open there is no room for it yet.
  const layout =
    size &&
    box &&
    box.width > 0 &&
    placeMap(size, box, at ? startView(size, box, at, turn) : { ...wholeMap, turn });
  const point = layout && at && pointOf(layout, at);
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
      style={[styles.peek, { height }]}>
      {photo && layout && !offPicture && (
        <MapPicture
          canvas={map.canvas}
          photo={photo}
          layout={layout}
          isFaint={!picture && map.offLayers.includes('faint')}
        />
      )}
      {layout && box && (
        <MapLayers
          box={box}
          layout={layout}
          isSheet={!picture && (ground.isSheet || offPicture)}
          drawing={map.drawing}
          off={map.offLayers}
          fog={map.fog}
        />
      )}
      {layout && layout.width >= leastSquare * (map.drawing?.across ?? 1) && (
        <MapLabels map={map} layout={layout} />
      )}
      {layout &&
        !map.offLayers.includes('pins') &&
        pins.map((pin) => (
          <PinMark key={pin.id} {...pointOf(layout, pin)} icon={pin.facts.icon} done={pin.facts.done} />
        ))}
      {layout && map.here && <PinMark {...pointOf(layout, map.here)} icon="here" selected />}
      {point && icon !== 'here' && <PinMark {...point} icon={icon} selected />}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    area: { flex: 1, overflow: 'hidden', backgroundColor: colors.background },
    missing: { padding: space.lg },
    zoom: { position: 'absolute', right: space.sm, top: space.sm, width: 44, gap: space.sm, zIndex: 2 },
    peek: { borderWidth, borderColor: colors.line, backgroundColor: colors.background, overflow: 'hidden' },
  });
