/** A photo over the whole screen, to pinch and drag, for reading the small print on it. */

import { useRef, useState } from 'react';
import {
  Image,
  Modal,
  PixelRatio,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewInstance,
} from 'react-native';

import { moveView, placeMap, type MapView } from '@/domain/maps/map';
import type { Size } from '@/domain/pictures/picture';
import type { ShownPhoto } from '@/state/pictures/photos';
import { space, useTheme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { TabGlyph } from '@/components/tabs/tab-box';
import { Button } from '@/components/ui/button';
import { sameSpot, twiceMs } from '@/components/touch/two-taps';

const whole: MapView = { x: 0.5, y: 0.5, zoom: 1 };
/** How close two taps come. */
const twiceZoom = 2.5;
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

type Props = { photo: ShownPhoto; words: string | null; onClose: () => void };

export function ZoomPhoto({ photo, words, onClose }: Props) {
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const [box, setBox] = useState<Size | null>(null);
  const [view, setView] = useState(whole);
  const area = useRef<ViewInstance>(null);
  /** Where the photo's part of the screen starts, to find the spot between two fingers. */
  const corner = useRef({ x: 0, y: 0 });
  const gesture = useRef<{ fingers: Fingers; view: MapView } | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const isTap = useRef(false);

  const nudge = (by: Parameters<typeof moveView>[3]) => {
    if (box) setView((from) => moveView(photo, box, from, by));
  };
  const inBox = ({ x, y }: { x: number; y: number }) => ({
    x: x - corner.current.x,
    y: y - corner.current.y,
  });

  function move(event: GestureResponderEvent) {
    if (!box || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    const from = gesture.current;
    // A finger more or less starts over from here, so nothing jumps.
    if (!from || from.fingers.count !== fingers.count) {
      if (from) isTap.current = false;
      gesture.current = { fingers, view };
      return;
    }
    const by = { x: fingers.x - from.fingers.x, y: fingers.y - from.fingers.y };
    if (isTap.current && fingers.count === 1 && Math.hypot(by.x, by.y) < 8) return;
    isTap.current = false;
    const scale = from.fingers.apart > 0 ? fingers.apart / from.fingers.apart : 1;
    setView(moveView(photo, box, from.view, { ...by, scale, at: inBox(from.fingers) }));
  }

  /** The second of two taps goes close to that spot, or back to the whole photo. */
  function end({ nativeEvent }: GestureResponderEvent) {
    gesture.current = null;
    if (!isTap.current || !box) return;
    const tap = { at: nativeEvent.timestamp, x: nativeEvent.pageX, y: nativeEvent.pageY };
    const before = lastTap.current;
    lastTap.current = tap;
    if (!before || tap.at - before.at > twiceMs) return;
    if (Math.hypot(tap.x - before.x, tap.y - before.y) > sameSpot) return;
    lastTap.current = null;
    setView(
      view.zoom > 1 ? whole : moveView(photo, box, view, { x: 0, y: 0, scale: twiceZoom, at: inBox(tap) }),
    );
  }

  function onLayout({ nativeEvent }: LayoutChangeEvent) {
    const { width, height } = nativeEvent.layout;
    if (width > 0 && height > 0) setBox({ width, height });
    area.current?.measureInWindow((x, y) => {
      corner.current = { x: x || 0, y: y || 0 };
    });
  }

  const layout = box && placeMap(photo, box, view);
  // Only its transform changes, because the phone would have to decode it again at another size.
  const width = photo.width / PixelRatio.get();
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}
      visible>
      <View
        style={[
          styles.page,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top,
            paddingBottom: Math.max(insets.bottom, space.md),
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}>
        <View
          ref={area}
          accessible
          accessibilityRole="image"
          accessibilityLabel={words ?? 'Photo without a description'}
          accessibilityActions={Object.entries(moves).map(([name, { label }]) => ({ name, label }))}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            const chosen = moves[actionName as keyof typeof moves];
            if (chosen) nudge(chosen.by);
          }}
          onLayout={onLayout}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(event) => {
            isTap.current = true;
            gesture.current = event.nativeEvent.touches.length > 0 ? { fingers: read(event), view } : null;
          }}
          onResponderMove={move}
          onResponderRelease={end}
          onResponderTerminate={() => {
            gesture.current = null;
          }}
          testID="zoom-photo"
          style={styles.photo}>
          {layout && (
            <Image
              accessible={false}
              source={{ uri: photo.uri }}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width,
                height: photo.height / PixelRatio.get(),
                transformOrigin: [0, 0, 0],
                transform: [
                  { translateX: layout.left },
                  { translateY: layout.top },
                  { scale: layout.width / width },
                ],
              }}
            />
          )}
        </View>
        <View style={styles.buttons}>
          <Button
            label="-"
            kind="quiet"
            accessibilityLabel="Zoom out"
            disabled={view.zoom <= 1}
            onPress={() => nudge(moves.out.by)}
          />
          <Button label="+" kind="quiet" accessibilityLabel="Zoom in" onPress={() => nudge(moves.in.by)} />
        </View>
        {/* Where Back is on every page. */}
        <View style={[styles.close, { left: insets.left + space.md, top: insets.top }]}>
          <Button
            label="Back"
            kind="quiet"
            small
            icon={(color) => <TabGlyph name="back" color={color} />}
            onPress={onClose}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  photo: { flex: 1, overflow: 'hidden' },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingTop: space.md,
  },
  close: { position: 'absolute' },
});
