/** Moves and zooms a photo in its frame. */

import { useRef, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type ViewProps } from 'react-native';

import { moveCrop, type Crop, type Size } from '@/domain/pictures/picture';
import type { ShownPhoto } from '@/state/pictures/photos';
import { borderWidth, useStyles, type Theme } from '@/theme';

import { CroppedPhoto } from './cropped-photo';
import { StillSheet } from '@/components/page/still-sheet';

type Props = PropsWithChildren<{
  photo: ShownPhoto;
  aspectRatio: number;
  /** The whole photo shows, so there is nothing to move. */
  whole?: boolean;
  onChange: (crop: Crop) => void;
  /** For VoiceOver, which can't drag or pinch. In points of the box, or times larger. */
  onMove: (by: Partial<{ x: number; y: number; scale: number }>) => void;
}>;

const step = 40;
const moves = {
  left: { label: 'Show more on the left', by: { x: step } },
  right: { label: 'Show more on the right', by: { x: -step } },
  up: { label: 'Show more at the top', by: { y: step } },
  down: { label: 'Show more at the bottom', by: { y: -step } },
  in: { label: 'Zoom in', by: { scale: 1.2 } },
  out: { label: 'Zoom out', by: { scale: 1 / 1.2 } },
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

/** Lets a view drag its photo with one finger and zoom it with two. */
export function useCropMoves(
  photo: Size & { crop: Crop },
  box: Size,
  onChange: (crop: Crop) => void,
  onMove: Props['onMove'],
): ViewProps {
  const start = useRef<{ fingers: ReturnType<typeof read>; crop: Crop } | null>(null);

  function move(event: GestureResponderEvent) {
    if (event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    // A finger more or less starts over from here, so nothing jumps.
    if (start.current?.fingers.count !== fingers.count) {
      start.current = { fingers, crop: photo.crop };
      return;
    }
    const { fingers: from, crop } = start.current;
    onChange(
      moveCrop(photo, box, crop, {
        x: fingers.x - from.x,
        y: fingers.y - from.y,
        scale: from.apart > 0 ? fingers.apart / from.apart : 1,
      }),
    );
  }

  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: () => {
      start.current = null;
    },
    onResponderMove: move,
    accessible: true,
    accessibilityRole: 'image',
    accessibilityLabel: 'The part of the photo that shows',
    accessibilityActions: Object.entries(moves).map(([name, { label }]) => ({ name, label })),
    onAccessibilityAction: ({ nativeEvent: { actionName } }) =>
      onMove(moves[actionName as keyof typeof moves]?.by ?? {}),
  };
}

/** A photo to drag and zoom, in the shape it will have. */
export function CropBox({ photo, aspectRatio, whole = false, onChange, onMove, children }: Props) {
  const styles = useStyles(makeStyles);
  const [box, setBox] = useState<Size>({ width: 1, height: 1 });
  const moving = useCropMoves(photo, box, onChange, onMove);
  return (
    <View
      {...(whole
        ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: 'The whole photo' }
        : moving)}
      onLayout={(event) => setBox(event.nativeEvent.layout)}
      style={[styles.box, { aspectRatio }]}>
      {!whole && <StillSheet />}
      <CroppedPhoto photo={photo} canFit={whole} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    box: { width: '100%', borderWidth, borderColor: colors.line, overflow: 'hidden' },
  });
