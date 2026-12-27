import { useRef, useState } from 'react';
import { Image, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import type { Size } from '@/domain/picture';
import { boxBetween, partsToPick, type Part } from '@/domain/screen-part';
import { borderWidth, useStyles, type Theme } from '@/theme';
import { usePageSize } from '@/theme/layout';

import { StillSheet } from './still-sheet';

type Props = {
  address: string;
  size: Size;
  /** The part that was read, when it isn't all of it. */
  part: Part | null;
  /** Set while the player drags a box over it. Gets the part once the finger lifts. */
  onPart?: (part: Part) => void;
};

/** The picture that was read, whole, with a frame around the part that counts. */
export function ScreenPicture({ address, size, part, onPart }: Props) {
  const styles = useStyles(makeStyles);
  const page = usePageSize();
  const [room, setRoom] = useState(0);
  const [dragged, setDragged] = useState<Part | null>(null);
  const start = useRef({ x: 0, y: 0, pageX: 0, pageY: 0 });

  // Larger while a finger has to aim at it.
  const most = page.height * (onPart ? 0.6 : 0.3);
  const width = Math.min(room, (most * size.width) / size.height);
  const height = (width * size.height) / size.width;
  const shown = { width, height };

  const partAt = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const { x, y, pageX: fromX, pageY: fromY } = start.current;
    return boxBetween({ x, y }, { x: x + pageX - fromX, y: y + pageY - fromY }, shown, size);
  };
  const moving = onPart && {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: ({ nativeEvent }: GestureResponderEvent) => {
      const { locationX, locationY, pageX, pageY } = nativeEvent;
      start.current = { x: locationX, y: locationY, pageX, pageY };
      setDragged(null);
    },
    onResponderMove: (event: GestureResponderEvent) => setDragged(partAt(event)),
    onResponderRelease: (event: GestureResponderEvent) => {
      const picked = partAt(event);
      setDragged(null);
      if (picked) onPart(picked);
    },
    onResponderTerminate: () => setDragged(null),
    accessibilityActions: Object.entries(partsToPick).map(([name, { label }]) => ({ name, label })),
    onAccessibilityAction: ({ nativeEvent: { actionName } }: { nativeEvent: { actionName: string } }) => {
      const of = partsToPick[actionName as keyof typeof partsToPick]?.of;
      if (of) onPart(of(size));
    },
  };
  const frame = onPart ? dragged : part;
  const scale = width / size.width;
  return (
    <View
      testID="picture-room"
      style={styles.room}
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}>
      {room > 0 && (
        <View
          testID="screen-picture"
          accessible
          accessibilityRole="image"
          accessibilityLabel={onPart ? 'Your picture. Pick the part to read.' : 'Your picture'}
          {...moving}
          style={shown}>
          {onPart && <StillSheet />}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={{ uri: address }} style={StyleSheet.absoluteFill} resizeMode="contain" />
            <View style={[StyleSheet.absoluteFill, styles.edge]} />
            {frame && (
              <View
                testID="picked-part"
                style={[
                  styles.frame,
                  {
                    left: frame.x * scale,
                    top: frame.y * scale,
                    width: frame.width * scale,
                    height: frame.height * scale,
                  },
                ]}
              />
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    room: { width: '100%', alignItems: 'center' },
    edge: { borderWidth, borderColor: colors.line },
    frame: { position: 'absolute', borderWidth: 3, borderColor: colors.accent },
  });
