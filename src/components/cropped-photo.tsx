import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { placePhoto, type Size } from '@/domain/picture';
import type { ShownPhoto } from '@/state/photos';

/** Fills its parent with the part of a photo the player chose. */
export function CroppedPhoto({ photo }: { photo: ShownPhoto }) {
  const [box, setBox] = useState<Size>();
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={(event) => setBox(event.nativeEvent.layout)}
      style={styles.box}>
      {box && box.width > 0 && box.height > 0 && (
        <Image source={{ uri: photo.uri }} style={[styles.photo, placePhoto(photo, box, photo.crop)]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  photo: { position: 'absolute' },
});
