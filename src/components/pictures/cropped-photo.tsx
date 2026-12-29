/** Shows the part of a photo the player chose. */

import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { placePhoto, showsWhole, type Size } from '@/domain/pictures/picture';
import type { ShownPhoto } from '@/state/pictures/photos';

type Props = {
  photo: ShownPhoto;
  /** Covers can show the whole photo, when its shape is far from the frame's or the player asks. */
  canFit?: boolean;
};

/** Fills its parent with the part of a photo the player chose, or all of it on a blurred copy. */
export function CroppedPhoto({ photo, canFit = false }: Props) {
  const [box, setBox] = useState<Size>();
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={(event) => setBox(event.nativeEvent.layout)}
      style={styles.box}>
      {box &&
        box.width > 0 &&
        box.height > 0 &&
        (canFit && showsWhole(photo, box, photo.crop, photo.fitting) ? (
          <>
            <Image source={{ uri: photo.uri }} resizeMode="cover" blurRadius={12} style={styles.around} />
            <View style={styles.dim} />
            <Image source={{ uri: photo.uri }} resizeMode="contain" style={StyleSheet.absoluteFill} />
          </>
        ) : (
          <Image source={{ uri: photo.uri }} style={[styles.photo, placePhoto(photo, box, photo.crop)]} />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  photo: { position: 'absolute' },
  // A blur is pale at the edges, so it runs past them.
  around: { position: 'absolute', top: '-10%', left: '-10%', width: '120%', height: '120%' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.3)' },
});
