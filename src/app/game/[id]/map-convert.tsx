import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { MapView } from '@/components/map-view';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { StillSheet } from '@/components/still-sheet';
import { useUndo } from '@/components/undo';
import { backTo, openMap, openPlaces } from '@/components/world-links';
import { drawnName, readSheet, sheetFor, type GameMap, type MapView as Where, type Spot } from '@/domain/map';
import { layGrid, readMap, spotOnPicture, survey, type Laid, type Survey } from '@/domain/map-reader';
import { inSteps } from '@/domain/steps';
import { useGame, useJournal, useMaps } from '@/state/journal-provider';
import { readPixels } from '@/state/map-pixels';
import { space } from '@/theme';
import { usePageSize } from '@/theme/layout';

/** Turns the picture of a map into rooms and hallways, on a map of its own beside it. */
export default function MapConvertScreen() {
  const { id, map: mapId } = useLocalSearchParams<{ id: string; map: string }>();
  const game = useGame(id);
  const maps = useMaps(id);
  const map = maps?.find((item) => item.id === mapId);
  if (!game || !maps) return <Screen />;
  const hasPicture = map && map.pictureId !== '' && !readSheet(map.pictureId);
  return (
    <FormScreen title={game.title} onCancel={() => backTo(() => openPlaces(id))}>
      <StillSheet />
      {hasPicture ? (
        <Convert key={mapId} map={map} names={maps.map(({ name }) => name)} />
      ) : (
        <AppText tone="textMuted">There is no picture of a map here any more.</AppText>
      )}
    </FormScreen>
  );
}

const sizeStep = 1.25;
const mostAcross = 140;
const fewestAcross = 8;

function Convert({ map, names }: { map: GameMap; names: string[] }) {
  const { games, maps: journal } = useJournal();
  const offerUndo = useUndo();
  const page = usePageSize();
  const { saving, problem, run } = useSave();
  const [found, setFound] = useState<Survey | null>(null);
  const [laid, setLaid] = useState<Laid | null>(null);
  const [failed, setFailed] = useState(false);
  const [taps, setTaps] = useState<Spot[]>([]);
  const [isOnlyTapped, setOnlyTapped] = useState(false);
  const [showsPicture, setShowsPicture] = useState(false);
  const [view, setView] = useState<Where>();

  const isGone = useRef(false);
  useEffect(() => () => void (isGone.current = true), []);

  const { pictureId } = map;
  useEffect(() => {
    let stopped = false;
    const start = async () => {
      const photo = await games.findPhoto(pictureId);
      if (!photo) throw new Error('The picture is missing.');
      const pixels = await readPixels(photo);
      const next = await inSteps(survey(pixels), () => stopped);
      const squares = next && (await inSteps(layGrid(next), () => stopped));
      if (!squares || stopped) return;
      setFound(next);
      setLaid(squares);
    };
    start().catch(() => !stopped && setFailed(true));
    return () => {
      stopped = true;
    };
  }, [games, pictureId]);

  const read = useMemo(() => laid && readMap(laid, { taps, isOnlyTapped }), [laid, taps, isOnlyTapped]);
  if (failed) return <AppText tone="textMuted">This picture can&apos;t be read as a map.</AppText>;

  const isBusy = !found || !laid || !read;
  const resize = (by: number) => async () => {
    if (!found || !laid) return;
    setLaid(null);
    const next = await inSteps(layGrid(found, laid.squares.wide * by), () => isGone.current);
    if (next) setLaid(next);
  };
  const fits = (by: number) => {
    if (!laid) return false;
    const across = Math.max(laid.squares.across, laid.squares.down) / by;
    return across <= mostAcross && across >= fewestAcross;
  };
  const isEmpty = read?.drawing.shapes.length === 0;
  const save = () =>
    run(async () => {
      if (!read) return;
      const { across, down } = read.drawing;
      const name = drawnName(map.name, names);
      const ground = sheetFor({ width: across * 24, height: down * 24 });
      const added = await journal.add(map.gameId, name, ground, read.drawing);
      offerUndo(`Added ${name}`, () => journal.remove(added));
      backTo(() => openPlaces(map.gameId));
      openMap(map.gameId, added);
    });

  return (
    <Panel main label="Turn into rooms">
      <AppText variant="small">
        {isOnlyTapped
          ? 'Tap the inside of each room or hallway. The rest stays empty.'
          : 'Tap anything that came out wrong. Tap a part again to turn it back.'}
      </AppText>
      <Chips accessibilityRole="radiogroup">
        <Chip role="radio" label="Rooms" selected={!showsPicture} onPress={() => setShowsPicture(false)} />
        <Chip role="radio" label="Picture" selected={showsPicture} onPress={() => setShowsPicture(true)} />
      </Chips>
      <View style={{ height: Math.max(220, page.height * 0.45) }}>
        {read ? (
          <MapView
            key={showsPicture ? 'picture' : 'rooms'}
            map={{
              name: map.name,
              pictureId: showsPicture
                ? pictureId
                : sheetFor({ width: read.drawing.across * 24, height: read.drawing.down * 24 }),
              drawing: showsPicture ? null : read.drawing,
              fog: null,
              here: null,
              offLayers: [],
              turn: 0,
              canvas: null,
            }}
            pins={[]}
            selected={null}
            view={view}
            onView={setView}
            onPin={ignore}
            onHold={ignore}
            onHere={ignore}
            onMoveHere={ignore}
            onMovePin={ignore}
            onTap={(spot) => setTaps([...taps, showsPicture ? spot : spotOnPicture(read, spot)])}
          />
        ) : (
          <AppText accessibilityLiveRegion="polite">Reading the map. Cancel stops it.</AppText>
        )}
      </View>
      {isEmpty && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          Nothing here yet. Tap Picture, then the inside of a room.
        </AppText>
      )}
      <View style={styles.row}>
        <Chip
          role="checkbox"
          label="Only what I tap"
          selected={isOnlyTapped}
          onPress={() => {
            // A tap means something else now, so they start over.
            setTaps([]);
            setOnlyTapped(!isOnlyTapped);
          }}
        />
        <View style={styles.grows}>
          <Button
            label="Undo tap"
            kind="quiet"
            small
            disabled={taps.length === 0}
            onPress={() => setTaps(taps.slice(0, -1))}
          />
        </View>
      </View>
      <View style={styles.row}>
        {(
          [
            ['Smaller squares', 1 / sizeStep],
            ['Larger squares', sizeStep],
          ] as const
        ).map(([label, by]) => (
          <View key={label} style={styles.grows}>
            <Button label={label} kind="quiet" small disabled={isBusy || !fits(by)} onPress={resize(by)} />
          </View>
        ))}
      </View>
      <AppText variant="small">
        Saves a new map to draw on. The picture and its pins stay as they are.
      </AppText>
      <Problem text={problem} />
      <Button label="Save as a new map" disabled={saving || isBusy || isEmpty} onPress={save} />
    </Panel>
  );
}

const ignore = () => undefined;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  grows: { flexGrow: 1 },
});
