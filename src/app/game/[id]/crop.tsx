import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { coverHeight, coverWidth } from '@/components/cover-scenes';
import { CropBox } from '@/components/crop-box';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { ProgressBar } from '@/components/progress-bar';
import { Screen } from '@/components/screen';
import { backTo } from '@/components/world-links';
import { moveCrop, mostZoom, photoCode, photoIdOf, type Crop } from '@/domain/picture';
import { useGame, useJournal, usePeople } from '@/state/journal-provider';
import { usePhoto } from '@/state/photos';
import { space } from '@/theme';
import { useLayout } from '@/theme/layout';

/** About the shapes a banner takes on a phone, an open iPhone Duo and one held sideways. */
const bannerShapes = {
  narrow: { label: 'Narrow', width: 382, height: 190 },
  open: { label: 'Wide', width: 669, height: 212 },
  sideways: { label: 'Widest', width: 867, height: 168 },
};
type Shape = keyof typeof bannerShapes;

/** Choose which part of a photo the cover or the banner shows. The photo stays whole. */
export default function CropScreen() {
  const {
    id,
    use,
    person: personId,
  } = useLocalSearchParams<{ id: string; use: 'cover' | 'banner' | 'portrait'; person?: string }>();
  const { games, people: journal } = useJournal();
  const people = usePeople(id);
  const game = useGame(id);
  const { twoPane } = useLayout();
  const [shape, setShape] = useState<Shape>(twoPane ? 'open' : 'narrow');
  const isBanner = use === 'banner';
  const portrait = people?.find((person) => person.id === personId)?.portrait ?? null;
  const code =
    use === 'portrait' ? portrait : isBanner ? (game?.banner ?? game?.cover ?? null) : (game?.cover ?? null);
  const saved = usePhoto(code);
  const [changed, setChanged] = useState<Crop | null>(null);
  const { saving, problem, run } = useSave();
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  const photoId = photoIdOf(code);
  if (!game || !people || saved === undefined) return <Screen />;
  if (!saved || !photoId) {
    // Undo can take the photo away while this page is open.
    return (
      <FormScreen title={game.title} onCancel={close}>
        <AppText tone="textMuted">There is no photo here any more.</AppText>
      </FormScreen>
    );
  }

  const photo = { ...saved, crop: changed ?? saved.crop };
  const size = isBanner
    ? bannerShapes[shape]
    : use === 'portrait'
      ? { width: 1, height: 1 }
      : { width: coverWidth, height: coverHeight };
  const move = (by: Partial<{ x: number; y: number; scale: number }>) =>
    setChanged(moveCrop(photo, size, photo.crop, { x: 0, y: 0, scale: 1, ...by }));
  const { zoom } = photo.crop;
  return (
    <FormScreen title={game.title} onCancel={close}>
      <Panel main label={{ banner: 'Banner', cover: 'Cover', portrait: 'Portrait' }[use]}>
        <View style={isBanner ? undefined : styles.cover}>
          <CropBox photo={photo} aspectRatio={size.width / size.height} onChange={setChanged} onMove={move}>
            {isBanner && (
              <>
                <View style={[styles.plate, styles.back]} />
                <View style={[styles.plate, styles.timer]} />
              </>
            )}
          </CropBox>
        </View>
        <AppText variant="small">
          {isBanner
            ? 'Drag to move it. Pinch to zoom. The boxes are where Back and the timer go.'
            : 'Drag to move it. Pinch to zoom.'}
        </AppText>
        {isBanner && (
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(bannerShapes) as Shape[]).map((name) => (
              <Chip
                key={name}
                role="radio"
                label={bannerShapes[name].label}
                selected={name === shape}
                onPress={() => setShape(name)}
              />
            ))}
          </Chips>
        )}
        <View style={styles.zoom}>
          <Button
            label="-"
            kind="quiet"
            accessibilityLabel="Zoom out"
            disabled={zoom <= 1}
            onPress={() => move({ scale: 1 / 1.2 })}
          />
          <View style={styles.bar}>
            <ProgressBar fraction={(zoom - 1) / (mostZoom - 1)} />
          </View>
          <Button
            label="+"
            kind="quiet"
            accessibilityLabel="Zoom in"
            disabled={zoom >= mostZoom}
            onPress={() => move({ scale: 1.2 })}
          />
        </View>
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          onPress={() =>
            run(async () => {
              const next = photoCode(photoId, photo.crop);
              await (use === 'portrait' && personId
                ? journal.setPortrait(personId, next)
                : games.setPictures(id, { [use]: next }));
              close();
            })
          }
        />
      </Panel>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  cover: { width: 220, maxWidth: '100%', alignSelf: 'center' },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: { flex: 1 },
  plate: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  back: { left: '5%', top: '10%', width: '24%', height: '23%' },
  timer: { right: '5%', bottom: '5%', width: '46%', height: '32%' },
});
