/** The box with a game's controls. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { linesOf } from '@/domain/journal/controls';
import { aboutControls, photosAbout, type GamePhoto } from '@/domain/pictures/photo';
import { photoCode } from '@/domain/pictures/picture';
import { usePhoto } from '@/state/pictures/photos';
import { useControls, usePhotos } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { ZoomPhoto } from '@/components/pictures/zoom-photo';

export const writeControls = (id: string) => router.push({ pathname: '/game/[id]/controls', params: { id } });

/** The controls, one on each line. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <View style={styles.lines}>
      {lines.map((line, index) => (
        <AppText key={`${index}-${line}`}>{line}</AppText>
      ))}
    </View>
  );
}

/** As wide as the box, because the names of the buttons are small. A tap fills the screen with it. */
function ControlsPhoto({ photo: { pictureId, description } }: { photo: GamePhoto }) {
  const shown = usePhoto(pictureId ? photoCode(pictureId) : null);
  const [isZoomed, setIsZoomed] = useState(false);
  if (!pictureId) return <AppText tone="textMuted">{description ?? 'Hidden photo'}</AppText>;
  if (!shown) return shown === null ? <AppText tone="textMuted">The picture is missing.</AppText> : null;
  return (
    <View style={styles.photo}>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={description ?? 'Photo of the controls'}
        accessibilityHint="Shows it on the whole screen, to zoom in"
        onPress={() => setIsZoomed(true)}>
        <Image
          accessible={false}
          source={{ uri: shown.uri }}
          resizeMode="contain"
          style={{ width: '100%', aspectRatio: shown.width / shown.height }}
        />
      </Pressable>
      {description && <AppText variant="small">{description}</AppText>}
      {isZoomed && <ZoomPhoto photo={shown} words={description} onClose={() => setIsZoomed(false)} />}
    </View>
  );
}

/** What the buttons do, as a box on the game's page and on Welcome back. */
export function ControlsBox({ gameId }: { gameId: string }) {
  const lines = linesOf(useControls(gameId));
  const photos = photosAbout(usePhotos(gameId) ?? [], aboutControls);
  const change = () => writeControls(gameId);
  if (lines.length === 0 && photos.length === 0) {
    return (
      <Panel label="Controls">
        <AppText variant="small">
          What each button does, one on each line. For coming back months later.
        </AppText>
        <Button label="+ Controls" kind="quiet" onPress={change} />
      </Panel>
    );
  }
  return (
    <Panel
      label="Controls"
      note={lines.length > 0 ? String(lines.length) : undefined}
      menu={[{ label: 'Change', onPress: change }]}>
      {lines.length > 0 && <Lines lines={lines} />}
      {photos.map((photo) => (
        <ControlsPhoto key={photo.id} photo={photo} />
      ))}
      <Button label="Change" kind="quiet" small accessibilityLabel="Change the controls" onPress={change} />
    </Panel>
  );
}

const styles = StyleSheet.create({ lines: { gap: space.sm }, photo: { gap: space.xs } });
