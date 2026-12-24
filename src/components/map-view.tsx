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

import {
  moveView,
  placeMap,
  pointOf,
  spotAt,
  startView,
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
import { PinButton, PinMark, type ShownPin } from './map-pin';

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
  pictureId: string;
  name: string;
  pins: ShownPin[];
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
};

/** A map to drag with one finger, zoom with two, and hold for a new pin. */
export function MapView(props: Props) {
  const { pictureId, name, pins, selected, view, onView, focus, aiming = false, onPin, onHold } = props;
  const styles = useStyles(makeStyles);
  const photo = usePhoto(photoCode(pictureId));
  const [box, setBox] = useState<Size | null>(null);
  const area = useRef<ViewInstance>(null);
  /** Where the map's corner is on the screen, to find the spot between two fingers. */
  const corner = useRef({ x: 0, y: 0 });
  const gesture = useRef<{ fingers: Fingers; view: Where; isTap: boolean; isOver: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const now = photo && box && (view ?? startView(photo, box, focus));
  const layout = now && placeMap(photo, box, now, aiming);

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

  function begin(event: GestureResponderEvent) {
    clearTimeout(timer.current);
    if (!now || !layout || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    gesture.current = { fingers, view: now, isTap: fingers.count === 1, isOver: false };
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
    if (!photo || !box || !now || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    const from = gesture.current;
    // A finger more or less starts over from here, so nothing jumps.
    if (!from || from.fingers.count !== fingers.count) {
      clearTimeout(timer.current);
      gesture.current = { fingers, view: now, isTap: false, isOver: from?.isOver ?? false };
      return;
    }
    if (from.isOver) return;
    const [x, y] = [fingers.x - from.fingers.x, fingers.y - from.fingers.y];
    if (from.isTap && Math.hypot(x, y) < slack) return;
    clearTimeout(timer.current);
    from.isTap = false;
    const scale = from.fingers.apart > 0 ? fingers.apart / from.fingers.apart : 1;
    onView(moveView(photo, box, from.view, { x, y, scale, at: inBox(from.fingers) }, aiming));
  }

  function end() {
    clearTimeout(timer.current);
    if (gesture.current?.isTap && !gesture.current.isOver && !aiming) onPin(null, false);
    gesture.current = null;
  }

  const nudge = (by: { x: number; y: number; scale: number }) => {
    if (photo && box && now) onView(moveView(photo, box, now, by, aiming));
  };

  return (
    <View ref={area} style={styles.area} onLayout={onLayout}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Map: ${name}`}
        accessibilityHint={aiming ? 'The new spot is in the middle' : undefined}
        accessibilityActions={Object.entries(moves).map(([action, { label }]) => ({ name: action, label }))}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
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
          gesture.current = null;
        }}
        style={StyleSheet.absoluteFill}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {photo && layout && <MapPicture photo={photo} layout={layout} />}
        </View>
      </View>
      {photo === null && <AppText style={styles.missing}>The picture is missing.</AppText>}
      {layout &&
        box &&
        pins.map((pin) => {
          const point = pointOf(layout, pin);
          return aiming ? (
            <PinMark key={pin.id} {...point} icon={pin.facts.icon} done={pin.facts.done} />
          ) : (
            <PinButton
              key={pin.id}
              pin={pin}
              {...point}
              selected={pin.id === selected}
              onPress={() => onPin(pin, point.y > box.height / 2)}
            />
          );
        })}
      {aiming && box && <PinMark x={box.width / 2} y={box.height / 2} icon="manage" selected />}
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
    </View>
  );
}

type PeekProps = {
  /** The one to show, or a new one that isn't saved yet. */
  picture: string | ShownPhoto;
  pins?: ShownPin[];
  /** Shows the map around this spot, with a pin on it. Without one the whole map shows. */
  at?: Spot;
  icon?: ShownPin['facts']['icon'];
  height: number;
};

/** A map to look at, without anything to touch. */
export function MapPeek({ picture, pins = [], at, icon = 'manage', height }: PeekProps) {
  const styles = useStyles(makeStyles);
  const saved = usePhoto(typeof picture === 'string' ? photoCode(picture) : null);
  const photo = typeof picture === 'string' ? saved : picture;
  const [box, setBox] = useState<Size | null>(null);
  const layout =
    photo && box && placeMap(photo, box, at ? startView(photo, box, at) : { x: 0.5, y: 0.5, zoom: 1 });
  const point = layout && at && pointOf(layout, at);
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
      style={[styles.peek, { height }]}>
      {photo && layout && <MapPicture photo={photo} layout={layout} />}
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
