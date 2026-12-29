/** Draws boxes on a picture, to say which part to read. */

import { useRef, useState } from 'react';
import { Image, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Size } from '@/domain/pictures/picture';
import {
  dragged,
  grabAt,
  lyingIn,
  partsToPick,
  wholePicture,
  zoomed,
  type Grab,
  type Look,
  type Part,
} from '@/domain/pictures/screen-part';
import type { ScreenLine } from '@/domain/pictures/screen-text';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

type Props = {
  address: string;
  size: Size;
  /** What the phone found, which gets a mark. */
  lines: ScreenLine[];
  parts: Part[];
  onChange: (parts: Part[]) => void;
};

/** A finger that moved less than this was a tap. */
const still = 10;

const removeAll = { name: 'none', label: 'Remove all boxes' };
const removeLast = { name: 'last', label: 'Remove the newest box' };

/**
 * The picture as large as it fits, with the boxes the player draws on it. One finger draws, moves and
 * resizes them. Two fingers move the picture and make it larger.
 */
export function ScreenAreas({ address, size, lines, parts, onChange }: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [room, setRoom] = useState<Size | null>(null);
  const [look, setLook] = useState<Look>(() => wholePicture(size));
  /** The boxes while a finger changes them. */
  const [moving, setMoving] = useState<Part[] | null>(null);
  const start = useRef<{ grab: Grab; at: { x: number; y: number }; pageX: number; pageY: number } | null>(
    null,
  );
  const pinch = useRef<{ from: ReturnType<typeof fingers>; look: Look } | null>(null);
  /** Where the room is on the page. */
  const origin = useRef({ x: 0, y: 0 });

  const fingers = ({ nativeEvent: { touches } }: GestureResponderEvent) => {
    const [a, b] = touches;
    return {
      x: (a.pageX + b.pageX) / 2 - origin.current.x,
      y: (a.pageY + b.pageY) / 2 - origin.current.y,
      apart: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
    };
  };
  const lying = room && lyingIn(room, size, look);

  /** Where the finger is now, or null when it has nothing in hand. */
  function changed({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) {
    if (!start.current || !lying) return null;
    const { grab, at, pageX: fromX, pageY: fromY } = start.current;
    const by = { x: pageX - fromX, y: pageY - fromY };
    const isTap = Math.hypot(by.x, by.y) < still;
    if (grab.is === 'remove') return isTap ? parts.filter((_, index) => index !== grab.index) : parts;
    return isTap ? parts : dragged(grab, at, { x: at.x + by.x, y: at.y + by.y }, parts, lying, size);
  }

  const touch = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: ({ nativeEvent }: GestureResponderEvent) => {
      const { locationX: x, locationY: y, pageX, pageY } = nativeEvent;
      origin.current = { x: pageX - x, y: pageY - y };
      pinch.current = null;
      start.current = lying && { grab: grabAt({ x, y }, parts, lying), at: { x, y }, pageX, pageY };
    },
    onResponderMove: (event: GestureResponderEvent) => {
      if (event.nativeEvent.touches.length > 1 && room) {
        // A second finger means the picture, so the box goes back to how it was.
        start.current = null;
        setMoving(null);
        const to = fingers(event);
        pinch.current ??= { from: to, look };
        setLook(zoomed(room, size, pinch.current.look, pinch.current.from, to));
        return;
      }
      pinch.current = null;
      // The X does something only when the finger lifts.
      if (start.current && start.current.grab.is !== 'remove') setMoving(changed(event));
    },
    onResponderRelease: (event: GestureResponderEvent) => {
      const next = changed(event);
      start.current = null;
      pinch.current = null;
      setMoving(null);
      if (next && next !== parts) onChange(next);
    },
    onResponderTerminate: () => {
      start.current = null;
      pinch.current = null;
      setMoving(null);
    },
    accessibilityActions: [
      ...Object.entries(partsToPick).map(([name, { label }]) => ({ name, label })),
      ...(parts.length > 0 ? [removeLast, removeAll] : []),
    ],
    onAccessibilityAction: ({ nativeEvent: { actionName } }: { nativeEvent: { actionName: string } }) => {
      if (actionName === removeAll.name) onChange([]);
      else if (actionName === removeLast.name) onChange(parts.slice(0, -1));
      else {
        const of = partsToPick[actionName as keyof typeof partsToPick]?.of;
        if (of) onChange([...parts, of(size)]);
      }
    },
  };

  const count = parts.length === 0 ? 'No boxes' : parts.length === 1 ? '1 box' : `${parts.length} boxes`;
  return (
    <View
      testID="screen-areas"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Your picture, to pick what to read"
      accessibilityValue={{ text: count }}
      {...touch}
      onLayout={({ nativeEvent }) => {
        const { width, height } = nativeEvent.layout;
        setRoom({ width, height });
      }}
      style={styles.room}>
      {room && lying && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image
            source={{ uri: address }}
            style={{
              position: 'absolute',
              left: lying.left,
              top: lying.top,
              width: size.width * lying.scale,
              height: size.height * lying.scale,
            }}
            resizeMode="stretch"
          />
          <Svg style={StyleSheet.absoluteFill} width={room.width} height={room.height}>
            <Path
              d={lines
                .map(({ corners: [ax, ay, bx, by, cx, cy, dx, dy] }) => {
                  const at = (x: number, y: number) =>
                    `${(lying.left + x * lying.scale).toFixed(1)} ${(lying.top + y * lying.scale).toFixed(1)}`;
                  return `M${at(ax, ay)}L${at(bx, by)}L${at(cx, cy)}L${at(dx, dy)}Z`;
                })
                .join('')}
              fill={colors.accent}
              fillOpacity={0.2}
              stroke={colors.accent}
              strokeOpacity={0.7}
              strokeWidth={1}
            />
          </Svg>
          {(moving ?? parts).map((part, index) => (
            <View
              key={index}
              testID="reading-box"
              style={[
                styles.box,
                {
                  left: lying.left + part.x * lying.scale,
                  top: lying.top + part.y * lying.scale,
                  width: part.width * lying.scale,
                  height: part.height * lying.scale,
                },
              ]}>
              <View style={[styles.corner, { left: -corner / 2, top: -corner / 2 }]} />
              <View style={[styles.corner, { left: -corner / 2, bottom: -corner / 2 }]} />
              <View style={[styles.corner, { right: -corner / 2, bottom: -corner / 2 }]} />
              <View style={styles.remove}>
                <Svg width={11} height={11} viewBox="0 0 11 11">
                  <Path stroke={colors.text} strokeWidth={2} d="M1 1L10 10M10 1L1 10" />
                </Svg>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const corner = 14;
const remove = 24;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    room: { flex: 1, marginVertical: space.sm, overflow: 'hidden' },
    box: { position: 'absolute', borderWidth: 3, borderColor: colors.accent },
    corner: {
      position: 'absolute',
      width: corner,
      height: corner,
      backgroundColor: colors.accent,
      borderWidth: 2,
      borderColor: colors.background,
    },
    remove: {
      position: 'absolute',
      right: -remove / 2,
      top: -remove / 2,
      width: remove,
      height: remove,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
      borderWidth: Math.max(borderWidth, 2),
      borderColor: colors.accent,
    },
  });
