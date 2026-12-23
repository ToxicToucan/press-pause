import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { HiddenGate, HideButton } from '@/components/hidden';
import { usePinFacts } from '@/components/map-pin';
import { MapPeek } from '@/components/map-view';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo, openMap, openPlaces } from '@/components/world-links';
import type { GameMap } from '@/domain/map';
import { centered, type Photo } from '@/domain/picture';
import { useGame, useJournal, useMaps, useRevealed } from '@/state/journal-provider';
import { mapSide, pastePhoto, pickPhoto, type ShownPhoto } from '@/state/photos';
import { space } from '@/theme';

const ways = [
  ['Photos', 'Pick from your photos', () => pickPhoto('library', mapSide)],
  ['Camera', 'Take a photo', () => pickPhoto('camera', mapSide)],
  ['Paste', 'Paste a picture', () => pastePhoto(mapSide)],
] as const;

/** A photo that isn't saved yet. */
const toShown = ({ data, width, height }: Photo): ShownPhoto => ({
  uri: `data:image/jpeg;base64,${data}`,
  width,
  height,
  crop: centered,
  fitting: null,
});

export default function MapFormScreen() {
  const { id, map: mapId, picture } = useLocalSearchParams<{ id: string; map?: string; picture?: string }>();
  const game = useGame(id);
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  const revealed = useRevealed('map', saved);
  const { record: map } = revealed;
  const close = () => backTo(() => openPlaces(id));
  if (!game || !maps || (saved && !map)) return <Screen />;
  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="map" record={saved} revealed={revealed} onCancel={close} />;
  }
  return (
    <FormScreen title={game.title} onCancel={close}>
      {mapId && !map ? (
        <AppText variant="screenTitle">This map isn&apos;t in your journal</AppText>
      ) : (
        <MapForm key={mapId} gameId={id} map={map ?? null} picture={picture ?? null} onClose={close} />
      )}
    </FormScreen>
  );
}

type Props = {
  gameId: string;
  /** Null for a new one. */
  map: GameMap | null;
  /** The id of a picture in the journal to start from. */
  picture: string | null;
  onClose: () => void;
};

function MapForm({ gameId, map, picture, onClose }: Props) {
  const { maps: journal } = useJournal();
  const find = usePinFacts(gameId);
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [name, setName] = useState(map?.name ?? '');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const shown = photo ? toShown(photo) : (map?.pictureId ?? picture);
  const pins = map && find ? find(map.pins) : [];

  const get = (from: (typeof ways)[number][2]) =>
    run(async () => {
      const next = await from();
      if (next) setPhoto(next);
    });
  const save = () =>
    run(async () => {
      if (map) {
        const before = await journal.edit(map.id, name, photo ?? undefined);
        if (photo) {
          offerUndo('Changed the map', () => journal.edit(map.id, before.name, before.pictureId));
        }
        return onClose();
      }
      const source = photo ?? picture;
      if (!source) return;
      const added = await journal.add(gameId, name, source);
      onClose();
      openMap(gameId, added);
    });

  return (
    <>
      <Panel main label={map ? 'Map' : 'New map'}>
        {shown ? (
          <MapPeek picture={shown} pins={pins} height={220} />
        ) : (
          <AppText>
            A screenshot of the game&apos;s map works best. A photo of a paper map or your own drawing is fine
            too.
          </AppText>
        )}
        {photo && pins.length > 0 && (
          <AppText variant="small">
            Your pins stay where they were. If they no longer fit, pick another picture or move them after.
          </AppText>
        )}
        <View style={styles.ways}>
          {ways.map(([label, about, from]) => (
            <View key={label} style={styles.way}>
              <Button
                label={label}
                kind={shown ? 'quiet' : 'outline'}
                small
                accessibilityLabel={about}
                disabled={saving}
                onPress={() => get(from)}
              />
            </View>
          ))}
        </View>
        {shown && (
          <>
            <Field
              label="Name"
              placeholder="Town, or Castle 2F"
              autoCapitalize="words"
              value={name}
              onChangeText={(text) => {
                setName(text);
                clearProblem();
              }}
            />
            <AppText variant="small">One map per floor or area works well.</AppText>
          </>
        )}
        {saving && (
          <AppText variant="small" accessibilityLiveRegion="polite">
            One moment.
          </AppText>
        )}
        <Problem text={problem} />
        {shown && <Button label="Save" disabled={saving} onPress={save} />}
      </Panel>
      {map && (
        <>
          <HideButton kind="map" record={map} />
          <Button
            label="Delete map"
            kind="quiet"
            disabled={saving}
            accessibilityHint="What its pins stand for stays in the journal."
            onPress={() =>
              run(async () => {
                await journal.remove(map.id);
                offerUndo(`Deleted ${map.name}`, () => journal.restore(map.id));
                // Past the page of the map, which has nothing to show now.
                router.dismissTo({ pathname: '/game/[id]', params: { id: gameId, tab: 'place' } });
              })
            }
          />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  way: { flexGrow: 1 },
});
