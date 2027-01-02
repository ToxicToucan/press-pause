/** Turn picture into rooms. */

import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { FloorRow } from '@/components/maps/floor-row';
import { MapColors } from '@/components/maps/map-colors';
import { MapView, type MapZoom } from '@/components/maps/map-view';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { StillSheet } from '@/components/page/still-sheet';
import { useUndo } from '@/components/ui/undo';
import { openMap, openPlaces } from '@/components/journal/game-routes';
import { floorsOf, mapOn } from '@/domain/maps/floors';
import { drawnName, readSheet, sheetFor, type GameMap, type MapView as Where } from '@/domain/maps/map';
import type { ColorTag } from '@/domain/maps/map-colors';
import {
  isFloorAt,
  layGrid,
  readMap,
  spotOnPicture,
  survey,
  type Laid,
  type MapTap,
  type Survey,
} from '@/domain/maps/map-reader';
import { inSteps } from '@/domain/basics/work-in-steps';
import { useJournal } from '@/state/journal-context';
import { useGame, useMaps } from '@/state/records';
import { readPixels } from '@/state/pictures/map-pixels';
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
    <FormScreen title={game.title} onCancel={() => leavePage(() => openPlaces(id))}>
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
/** Thin paths on a large map need small squares, and zooming in makes them large enough to tap. */
const mostAcross = 200;
const fewestAcross = 8;

/**
 * Turns the picture of a map into rooms that can be changed. Reading the picture takes several steps, so it
 * is done in small pieces between which the page can still answer to a tap.
 */
function Convert({ map, names }: { map: GameMap; names: string[] }) {
  const { games, maps: journal } = useJournal();
  const offerUndo = useUndo();
  const page = usePageSize();
  const { saving, problem, run } = useSave();
  const [found, setFound] = useState<Survey | null>(null);
  const [laid, setLaid] = useState<Laid | null>(null);
  const [failed, setFailed] = useState(false);
  const [taps, setTaps] = useState<MapTap[]>([]);
  const [tags, setTags] = useState<Record<number, ColorTag>>({});
  const [isOnlyTapped, setOnlyTapped] = useState(false);
  const [showsPicture, setShowsPicture] = useState(false);
  const [view, setView] = useState<Where>();
  const zoom = useRef<MapZoom>(null);
  const [pickedFloor, setPickedFloor] = useState<number | null>(null);

  // Work that was started can finish after the page is closed, and has to know that nobody waits for it.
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

  // The rooms, with what the player said about colors and spots.
  const read = useMemo(
    () => laid && readMap(laid, { taps, tags, isOnlyTapped }),
    [laid, taps, tags, isOnlyTapped],
  );
  const floors = floorsOf(read?.drawing ?? null);
  // A color that was on it may be on another floor now.
  const floor =
    pickedFloor !== null && floors.length > 1 && floors.includes(pickedFloor) ? pickedFloor : null;
  const shown = useMemo(
    () =>
      read && {
        name: map.name,
        pictureId: showsPicture
          ? pictureId
          : sheetFor({ width: read.drawing.across * 24, height: read.drawing.down * 24 }),
        ...mapOn({ drawing: showsPicture ? null : read.drawing, fog: null, here: null }, floor),
        offLayers: [],
        canvas: null,
        turn: 0 as const,
      },
    [read, map.name, pictureId, showsPicture, floor],
  );
  if (failed) return <AppText tone="textMuted">This picture can&apos;t be read as a map.</AppText>;

  const isBusy = !found || !laid || !read;
  // The squares were guessed too large or too small. This lays them again.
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
      leavePage(() => openPlaces(map.gameId));
      openMap(map.gameId, added);
    });

  return (
    <Panel main label="Turn into rooms">
      <AppText variant="small">
        {isOnlyTapped
          ? 'Tap the inside of each room or hallway. The rest stays empty.'
          : 'Tap anything that came out wrong. Tap it again to turn it back.'}
      </AppText>
      <View style={styles.row}>
        <Chips accessibilityRole="radiogroup" style={styles.grows}>
          <Chip role="radio" label="Rooms" selected={!showsPicture} onPress={() => setShowsPicture(false)} />
          <Chip role="radio" label="Picture" selected={showsPicture} onPress={() => setShowsPicture(true)} />
        </Chips>
        <Button
          label="-"
          kind="quiet"
          small
          accessibilityLabel="Zoom out"
          disabled={!read}
          onPress={() => zoom.current?.out()}
        />
        <Button
          label="+"
          kind="quiet"
          small
          accessibilityLabel="Zoom in"
          disabled={!read}
          onPress={() => zoom.current?.in()}
        />
      </View>
      {!showsPicture && <FloorRow floors={floors} picked={floor} onPick={setPickedFloor} />}
      <View style={{ height: Math.max(220, page.height * 0.45) }}>
        {read && shown ? (
          <MapView
            key={showsPicture ? 'picture' : 'rooms'}
            zoom={zoom}
            map={shown}
            pins={[]}
            selected={null}
            view={view}
            onView={setView}
            onPin={ignore}
            onHold={ignore}
            onHere={ignore}
            onMoveHere={ignore}
            onMovePin={ignore}
            onTap={(spot) => {
              const at = showsPicture ? spot : spotOnPicture(read, spot);
              setTaps([...taps, { ...at, isFloor: !isFloorAt(read, at) }]);
            }}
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
      {!isOnlyTapped && read && read.colors.length > 0 && (
        <MapColors colors={read.colors} onTag={(index, tag) => setTags({ ...tags, [index]: tag })} />
      )}
      <View style={styles.row}>
        <View style={styles.grows}>
          <Button
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isOnlyTapped }}
            aria-checked={isOnlyTapped}
            label="Only my taps"
            kind={isOnlyTapped ? 'primary' : 'quiet'}
            small
            onPress={() => {
              // A tap means something else now, so they start over.
              setTaps([]);
              setOnlyTapped(!isOnlyTapped);
            }}
          />
        </View>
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
        <AppText variant="small" style={styles.name}>
          Squares
        </AppText>
        {(
          [
            ['Smaller', 1 / sizeStep],
            ['Larger', sizeStep],
          ] as const
        ).map(([label, by]) => (
          <View key={label} style={styles.grows}>
            <Button
              label={label}
              accessibilityLabel={`${label} squares`}
              kind="quiet"
              small
              disabled={isBusy || !fits(by)}
              onPress={resize(by)}
            />
          </View>
        ))}
      </View>
      <AppText variant="small">
        Saves a new map to draw on. The picture and its pins stay as they are.
      </AppText>
      <Problem text={problem} />
      <Button
        label="Save as a new map"
        disabled={saving || isBusy}
        why={!isBusy && isEmpty && 'Pick a room first.'}
        onPress={save}
      />
    </Panel>
  );
}

const ignore = () => undefined;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.sm },
  grows: { flex: 1 },
  name: { alignSelf: 'center' },
});
