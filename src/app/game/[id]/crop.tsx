/** Picks the part of a photo that shows. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { coverHeight, coverWidth } from '@/components/pictures/cover-scenes';
import { CropBox } from '@/components/pictures/crop-box';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Screen } from '@/components/page/screen';
import { sizeOfBox } from '@/components/bookcase/packaging';
import { sideSize } from '@/domain/shelves/bookcase';
import type { GamePictures } from '@/domain/games/game';
import {
  moveCrop,
  mostZoom,
  photoCode,
  photoIdOf,
  showsWhole,
  type Crop,
  type Fitting,
} from '@/domain/pictures/picture';
import { useJournal } from '@/state/journal-context';
import { useConsoleJokes } from '@/state/preferences';
import { useGame, usePeople } from '@/state/records';
import { turnPhoto, usePhoto } from '@/state/pictures/photos';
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
  } = useLocalSearchParams<{ id: string; use: keyof GamePictures | 'portrait'; person?: string }>();
  const { games, people: journal } = useJournal();
  const jokes = useConsoleJokes();
  const people = usePeople(id);
  const game = useGame(id);
  const { twoPane } = useLayout();
  // A banner looks different on a narrow and an open phone, so both can be looked at here.
  const [shape, setShape] = useState<Shape>(twoPane ? 'open' : 'narrow');
  const isBanner = use === 'banner';
  // The picture that is cropped, and its saved crop. The same page is for covers, banners, spines and
  // portraits.
  const portrait = people?.find((person) => person.id === personId)?.portrait ?? null;
  const code =
    use === 'portrait' ? portrait : isBanner ? (game?.banner ?? game?.cover ?? null) : (game?.[use] ?? null);
  const saved = usePhoto(code);
  const [changed, setChanged] = useState<Crop | null>(null);
  const [chosen, setChosen] = useState<Fitting>(null);
  const { saving, problem, run } = useSave();
  const close = () => leaveToGame(id);
  const photoId = photoIdOf(code);
  if (!game || !people || saved === undefined) return <Screen />;
  if (!saved || !photoId) {
    // Undo can take the photo away while this page is open.
    return (
      <FormScreen title={game.title} onCancel={close}>
        <GoneNotice text="There is no photo here any more." />
      </FormScreen>
    );
  }

  // The shape of the frame. Only the relation of width to height counts.
  const size = isBanner
    ? bannerShapes[shape]
    : use === 'portrait'
      ? { width: 1, height: 1 }
      : use === 'spine'
        ? sideSize('spine', sizeOfBox(game, 100, jokes))
        : { width: coverWidth, height: coverHeight };
  const isWhole = use === 'cover' && showsWhole(saved, size, saved.crop, chosen ?? saved.fitting);
  // What was changed here comes over what is saved, and is only kept with Save.
  const photo = { ...saved, crop: changed ?? saved.crop, fitting: isWhole ? ('fit' as const) : null };
  const move = (by: Partial<{ x: number; y: number; scale: number }>) =>
    setChanged(moveCrop(photo, size, photo.crop, { x: 0, y: 0, scale: 1, ...by }));
  const { zoom } = photo.crop;
  return (
    <FormScreen title={game.title} onCancel={close}>
      <Panel main label={{ banner: 'Banner', cover: 'Cover', portrait: 'Portrait', spine: 'Spine' }[use]}>
        <View style={isBanner ? undefined : [styles.cover, use === 'spine' && styles.spine]}>
          <CropBox
            photo={photo}
            whole={isWhole}
            aspectRatio={size.width / size.height}
            onChange={setChanged}
            onMove={move}>
            {isBanner && (
              <>
                <View style={[styles.plate, styles.back]} />
                <View style={[styles.plate, styles.status]} />
              </>
            )}
          </CropBox>
        </View>
        {use === 'cover' && (
          <Chips accessibilityRole="radiogroup">
            <Chip role="radio" label="Fit" selected={isWhole} onPress={() => setChosen('fit')} />
            <Chip role="radio" label="Fill" selected={!isWhole} onPress={() => setChosen('fill')} />
          </Chips>
        )}
        <AppText variant="small">
          {isWhole
            ? 'The whole picture shows, with a blurred copy around it.'
            : isBanner
              ? 'Drag to move it. Pinch to zoom. The boxes are where Back and the status go.'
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
        {!isWhole && (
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
        )}
        {use === 'spine' && (
          <Button
            label="Turn"
            kind="quiet"
            accessibilityHint="Turns the picture a quarter to the right"
            disabled={saving}
            onPress={() =>
              run(async () => {
                await games.setPhoto(id, 'spine', await turnPhoto(saved));
                setChanged(null);
              })
            }
          />
        )}
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          onPress={() =>
            run(async () => {
              const next = photoCode(
                photoId,
                photo.crop,
                use === 'cover' ? (isWhole ? 'fit' : 'fill') : null,
              );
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
  spine: { width: 110 },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: { flex: 1 },
  plate: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  back: { left: '5%', top: '12%', width: '8%', height: '17%' },
  status: { right: '5%', top: '12%', width: '8%', height: '17%' },
});
