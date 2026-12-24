import { useEffect, useRef, useState } from 'react';
import {
  Image,
  PixelRatio,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewInstance,
} from 'react-native';

import type { Grid } from '@/domain/drawing';
import {
  moveView,
  placeMap,
  pointOf,
  sheet,
  sheetSize,
  spotAt,
  startView,
  type GameMap,
  type MapLayout,
  type MapView as Where,
  type Spot,
} from '@/domain/map';
import { photoCode, type Size } from '@/domain/picture';
import { usePhoto, type ShownPhoto } from '@/state/photos';
import { buzz } from '@/state/feel';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { MapLayers } from './map-layers';
import { PinButton, PinDrop, PinMark, underPage, type ShownPin } from './map-pin';

/**
 * The picture keeps one size and is only scaled as it is drawn. Giving it a new
 * size would make iOS decode it again at every step of a pinch.
 */
function MapPicture({ photo, layout }: { photo: ShownPhoto; layout: MapLayout }) {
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
        transformOrigin: [0, 0, 0],
        transform: [{ translateX: layout.left }, { translateY: layout.top }, { scale: layout.width / width }],
      }}
    />
  );
}

/** A picture, or the size of the sheet when the map is only drawn. */
export function useGround(pictureId: string | null) {
  const photo = usePhoto(pictureId === null || pictureId === sheet ? null : photoCode(pictureId));
  const isSheet = pictureId === sheet;
  return { photo: isSheet ? null : photo, size: isSheet ? sheetSize : photo, isSheet };
}

/** What one finger does in place of moving the map. Two fingers still move it. */
export type FingerTool = {
  /** Shows the squares it snaps to. */
  grid?: Grid;
  start: (spot: Spot) => void;
  move: (spot: Spot) => void;
  end: () => void;
  /** A second finger came down, so the first one wasn't meant. */
  cancel: () => void;
  /** Does it in the middle of the screen, for VoiceOver, where nothing can be dragged. */
  middle: { label: string; act: (spot: Spot) => void } | null;
};

const wholeMap: Where = { x: 0.5, y: 0.5, zoom: 1 };

/** Moving less than this is still a tap or a hold. */
const slack = 8;
const holdFor = 450;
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
type Fingers = ReturnType<typeof read>;

type Props = {
  map: Pick<GameMap, 'pictureId' | 'name' | 'drawing' | 'fog'>;
  /** Null until they are loaded. */
  pins: ShownPin[] | null;
  selected: string | null;
  /** Undefined until the map is on the screen for the first time. */
  view: Where | undefined;
  onView: (view: Where) => void;
  /** What to start around. */
  focus?: Spot;
  /** Shows a pin in the middle, for picking a spot by moving the map under it. */
  aiming?: boolean;
  /** `isLow` is true when the pin is in the lower half, where a window would cover it. */
  onPin: (pin: ShownPin | null, isLow: boolean) => void;
  onHold: (spot: Spot) => void;
  /** A pin was dragged somewhere else. */
  onMovePin: (pin: ShownPin, to: Spot) => void;
  tool?: FingerTool | null;
};

/** A map to drag with one finger, zoom with two, and hold for a new pin. */
export function MapView(props: Props) {
  const { map, pins, selected, view, onView, focus, aiming = false, tool = null } = props;
  const { onPin, onHold, onMovePin } = props;
  const styles = useStyles(makeStyles);
  const { photo, size, isSheet } = useGround(map.pictureId);
  const [box, setBox] = useState<Size | null>(null);
  const area = useRef<ViewInstance>(null);
  /** Where the map's corner is on the screen, to find the spot between two fingers. */
  const corner = useRef({ x: 0, y: 0 });
  const gesture = useRef<{ fingers: Fingers; view: Where; isTap: boolean; isOver: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A sheet shows whole, because its edges are where the drawing ends.
  const start = isSheet && !focus ? wholeMap : size && box && startView(size, box, focus);
  const now = size && box && start && (view ?? start);
  const layout = now && placeMap(size, box, now, aiming);

  // Those that were there when the map opened don't fall into place, only what comes later.
  const [first, setFirst] = useState<string[] | null>(null);
  if (!first && pins && layout) setFirst(pins.map(({ id }) => id));

  // The page has to know which spot is in the middle, also when the map was never moved.
  useEffect(() => {
    if (aiming && !view && now) onView(now);
  });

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

  /** Past the edge counts as the edge, so a room can reach it. */
  const nearest = (point: { x: number; y: number }): Spot | null => {
    if (!layout) return null;
    const { x, y } = inBox(point);
    const keep = (value: number) => Math.min(1, Math.max(0, value));
    return { x: keep((x - layout.left) / layout.width), y: keep((y - layout.top) / layout.height) };
  };

  function begin(event: GestureResponderEvent) {
    clearTimeout(timer.current);
    if (!now || !layout || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    gesture.current = { fingers, view: now, isTap: fingers.count === 1, isOver: false };
    if (tool) {
      const spot = nearest(fingers);
      if (fingers.count === 1 && spot) tool.start(spot);
      return;
    }
    if (aiming || fingers.count > 1) return;
    timer.current = setTimeout(() => {
      const spot = spotAt(layout, inBox(fingers));
      if (!gesture.current?.isTap || !spot) return;
      // The finger is still down, and moving it now shouldn't move the map.
      gesture.current.isOver = true;
      buzz('hold');
      onHold(spot);
    }, holdFor);
  }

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
    } else if (gesture.current?.isTap && !gesture.current.isOver && !aiming) onPin(null, false);
    gesture.current = null;
  }

  const nudge = (by: { x: number; y: number; scale: number }) => {
    if (size && box && now) onView(moveView(size, box, now, by, aiming));
  };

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
          {photo && layout && <MapPicture photo={photo} layout={layout} />}
          {layout && box && (
            <MapLayers box={box} layout={layout} isSheet={isSheet} {...map} grid={tool?.grid} />
          )}
        </View>
      </View>
      {size === null && <AppText style={styles.missing}>The picture is missing.</AppText>}
      {layout &&
        box &&
        pins?.map((pin) => {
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
                onMove={(by) => {
                  const to = { x: pin.x + by.x / layout.width, y: pin.y + by.y / layout.height };
                  if (to.x >= 0 && to.x <= 1 && to.y >= 0 && to.y <= 1) onMovePin(pin, to);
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
      {aiming && box && <PinMark x={box.width / 2} y={box.height / 2} icon="manage" selected />}
      {/* While drawing they would cover a corner of the map, and two fingers do the same. */}
      {!tool && (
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

type PeekProps = {
  map: Pick<GameMap, 'pictureId' | 'drawing' | 'fog'>;
  /** A new picture that isn't saved yet, shown in place of the map's own. */
  picture?: ShownPhoto | null;
  pins?: ShownPin[];
  /** Shows the map around this spot, with a pin on it. Without one the whole map shows. */
  at?: Spot;
  icon?: ShownPin['facts']['icon'];
  height: number;
};

/** A map to look at, without anything to touch. */
export function MapPeek({ map, picture, pins = [], at, icon = 'manage', height }: PeekProps) {
  const styles = useStyles(makeStyles);
  const ground = useGround(picture ? null : map.pictureId);
  const photo = picture ?? ground.photo;
  const size = picture ?? ground.size;
  const [box, setBox] = useState<Size | null>(null);
  const layout = size && box && placeMap(size, box, at ? startView(size, box, at) : wholeMap);
  const point = layout && at && pointOf(layout, at);
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
      style={[styles.peek, { height }]}>
      {photo && layout && <MapPicture photo={photo} layout={layout} />}
      {layout && box && (
        <MapLayers box={box} layout={layout} isSheet={ground.isSheet} drawing={map.drawing} fog={map.fog} />
      )}
      {layout &&
        pins.map((pin) => (
          <PinMark key={pin.id} {...pointOf(layout, pin)} icon={pin.facts.icon} done={pin.facts.done} />
        ))}
      {point && <PinMark {...point} icon={icon} selected />}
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
