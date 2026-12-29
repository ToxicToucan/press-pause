/** The picture whose words were read. */

import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import type { Size } from '@/domain/pictures/picture';
import type { Part } from '@/domain/pictures/screen-part';
import { borderWidth, useStyles, type Theme } from '@/theme';
import { usePageSize } from '@/theme/layout';

type Props = {
  address: string;
  size: Size;
  /** The parts that were read. None when it was all of it. */
  parts: Part[];
};

/** The picture that was read, whole, with a frame around each part that counts. */
export function ScreenPicture({ address, size, parts }: Props) {
  const styles = useStyles(makeStyles);
  const page = usePageSize();
  const [room, setRoom] = useState(0);
  const width = Math.min(room, (page.height * 0.3 * size.width) / size.height);
  const scale = width / size.width;
  return (
    <View style={styles.room} onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}>
      {room > 0 && (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel="Your picture"
          style={{ width, height: size.height * scale }}>
          <Image source={{ uri: address }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          <View style={[StyleSheet.absoluteFill, styles.edge]} />
          {parts.map((part, index) => (
            <View
              key={index}
              style={[
                styles.frame,
                {
                  left: part.x * scale,
                  top: part.y * scale,
                  width: part.width * scale,
                  height: part.height * scale,
                },
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    room: { width: '100%', alignItems: 'center' },
    edge: { borderWidth, borderColor: colors.line },
    frame: { position: 'absolute', borderWidth: 2, borderColor: colors.accent },
  });
