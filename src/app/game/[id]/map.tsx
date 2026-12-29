import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CanvasBar } from '@/components/maps/canvas-bar';
import { Chip } from '@/components/ui/chip';
import { DoorCard } from '@/components/maps/door-card';
import { Compass, NorthMenu, TurnButtons } from '@/components/maps/compass';
import { doneWord, useEntryActions, writeEntry } from '@/components/journal/entries';
import { FloorRow } from '@/components/maps/floor-row';
import { Problem, useSave } from '@/components/page/form-screen';
import { HiddenNotice } from '@/components/journal/hidden';
import { LayerChips } from '@/components/maps/layer-chips';
import { useMapActions } from '@/components/maps/map-menu';
import { usePinFacts, type ShownPin } from '@/components/maps/map-pin';
import { useDrawTool, useFogTool, type FogTool } from '@/components/maps/map-tools';
import { MapView, useGround } from '@/components/maps/map-view';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SlidingText } from '@/components/ui/sliding-text';
import { stampPaths } from '@/components/maps/stamp-icons';
import { StillSheet } from '@/components/page/still-sheet';
import { TrashBin, useBin } from '@/components/touch/trash-bin';
import { usePageBottom, useUndo } from '@/components/ui/undo';
import {
  backTo,
  openPerson,
  openPlace,
  openPlaces,
  openRead,
  writeOnMap,
  writePerson,
  writePlace,
} from '@/components/journal/world-links';
import { layers, shapeAt, stampReach, type Drawing, type DrawTool, type Shape } from '@/domain/maps/drawing';
import { gridOn, writeCanvas } from '@/domain/maps/canvas';
import { doorAt } from '@/domain/maps/map-words';
import { canSolve } from '@/domain/journal/finds';
import {
  changedFloors,
  floorAt,
  floorOf,
  floorsOn,
  inReach,
  mapOn,
  nameFloor,
  nextTo,
  onFloor,
  putFloor,
  sayFloor,
  withFloor,
  workFloor,
} from '@/domain/maps/floors';
import { covered, rubFog, type Fog } from '@/domain/maps/fog';
import {
  doors,
  doorStates,
  setDoor,
  spotOf,
  stateOf,
  type DoorState,
  isSame,
  linkFloors,
  linkStairs,
  stairsOn,
  stampIcons,
  stamps,
  type Stamp,
  type StampIcon,
} from '@/domain/maps/stamps';
import {
  quarter,
  readSpot,
  readSheet,
  roundTurn,
  sheet,
  sheetSize,
  writeSpot,
  type GameMap,
  type MapView as Where,
  type Spot,
} from '@/domain/maps/map';
import { buzz } from '@/state/feel';
import { useJournal } from '@/state/journal-context';
import { useEntries, useMaps, useRevealed } from '@/state/records';
import { keepLastFloor, keepLastMap, lastFloor, takeDropped } from '@/state/last-map';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { useLayout, useScreenInsets } from '@/theme/layout';

export default function MapScreen() {
  const {
    id,
    map: mapId,
    pin,
    draw,
    here,
    near,
  } = useLocalSearchParams<{
    id: string;
    map: string;
    pin?: string;
    draw?: string;
    /** Asks where the player is, as I'm done does. */
    here?: string;
    /** A spot to start around, such as the stairs they came by. */
    near?: string;
  }>();
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  const revealed = useRevealed('map', saved);
  const { record: map } = revealed;
  const { size } = useGround(map?.pictureId ?? null, map?.canvas);
  const back = <BackLink onPress={() => backTo(() => openPlaces(id))} />;
  if (!maps || (saved && !map)) return <Screen />;
  if (!saved || !map) {
    return (
      <Screen>
        {back}
        <AppText variant="screenTitle">This map isn&apos;t in your journal</AppText>
      </Screen>
    );
  }
  if (saved.hidden.length > 0 && !revealed.isOpen && map.pictureId === '') {
    return (
      <Screen>
        {back}
        <AppText variant="screenTitle">{saved.name}</AppText>
        <HiddenNotice kind="map" record={saved} revealed={revealed} />
      </Screen>
    );
  }
  // The squares depend on the size of the picture, so the pen waits for it.
  if (draw === '1' && size === undefined) return <Screen />;
  return (
    <MapPage
      key={map.id}
      map={map}
      others={maps}
      startPin={pin}
      startsDrawing={draw === '1' && size !== null}
      asksHere={here === '1'}
      near={readSpot(near)}
    />
  );
}

/** The middle of the screen picks a spot: for a new pin when `pin` is null, to move one, or for the player. */
type Aim = { pin: ShownPin | null; isHere?: boolean };

type PageProps = {
  map: GameMap;
  others: GameMap[];
  startPin?: string;
  startsDrawing: boolean;
  asksHere: boolean;
  near: Spot | null;
};

function MapPage({ map, others, startPin, startsDrawing, asksHere, near }: PageProps) {
  const { id, gameId } = map;
  const { maps: journal } = useJournal();
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const find = usePinFacts(gameId);
  const offerUndo = useUndo();
  const bin = useBin();
  const { problem, run } = useSave();
  const { inClockStrip } = useLayout();
  const back = () => backTo(() => openPlaces(gameId));
  const [view, setView] = useState<Where>();
  const [picked, setPicked] = useState<{ id: string; isLow: boolean } | null>(
    startPin ? { id: startPin, isLow: false } : null,
  );
  /** Where the pin being dropped is, for its card. A window in the upper half leaves room for the message below. */
  const [dropsLow, setDropsLow] = useState(true);
  const pageBottom = usePageBottom();
  /** How far down the card of a pin reaches when it is at the top. */
  const [cardEnd, setCardEnd] = useState<{ pin: string; y: number } | null>(null);
  // A new pin opens its card, so a note can be written right there. Leaving it alone is fine too.
  useFocusEffect(
    useCallback(() => {
      const fresh = takeDropped(id);
      if (fresh) setPicked({ id: fresh, isLow: dropsLow });
    }, [id, dropsLow]),
  );
  const [aim, setAim] = useState<Aim | null>(asksHere ? { pin: null, isHere: true } : null);
  const names = useRef<ScrollViewInstance>(null);
  // Marking a spot later must not move the map.
  const [focus] = useState(() => map.pins.find((item) => item.id === startPin) ?? near ?? map.here);
  /** The floor in view. Null is all of them, which is also a map with only one. */
  const [floor, setFloor] = useState<number | null>(() => {
    if (floorsOn(map).length < 2) return null;
    return focus ? floorOf(focus) : (lastFloor(id) ?? null);
  });
  useEffect(() => keepLastFloor(id, floor), [id, floor]);
  /** Kept here as well, so a second tap doesn't wait for the first to be saved. */
  const [turn, setTurn] = useState(map.turn);
  const [asksNorth, setAsksNorth] = useState(false);
  const turnTo = (degrees: number) => {
    buzz('pick');
    setTurn(roundTurn(degrees));
    void run(() => journal.setTurn(id, roundTurn(degrees)));
  };
  /** Where north is on the screen, with the map as it is turned now. */
  const northNow = roundTurn(map.north + turn);
  const [mode, setMode] = useState<'look' | 'draw' | 'fog'>(startsDrawing ? 'draw' : 'look');
  /** The options of the map, and of what is at a spot when that was held. */
  const [menu, setMenu] = useState<{ at: Spot | null; wide?: number; isLow?: boolean } | null>(null);
  /** Stairs that are about to lead somewhere. */
  const [linking, setLinking] = useState<Stamp | null>(null);
  const [showsLayers, setShowsLayers] = useState(false);
  const [addsFloor, setAddsFloor] = useState(false);
  useEffect(() => keepLastMap(gameId, id), [gameId, id]);
  const { size } = useGround(map.pictureId, map.canvas);
  const grid = gridOn(size ?? sheetSize, map.canvas);
  const isSheet = readSheet(map.pictureId) !== null;
  const pins = find?.(map.pins) ?? null;
  const pin = pins?.find((item) => item.id === picked?.id);

  const dropAt = ({ x, y, floor: at = 1 }: Spot, isLow = true) => {
    setDropsLow(isLow);
    setPicked(null);
    setAim(null);
    router.push({
      pathname: '/game/[id]/pin',
      params: { id: gameId, map: id, x: String(x), y: String(y), floor: String(at) },
    });
  };
  const markHere = (spot: Spot | null) =>
    run(async () => {
      const before = await journal.setHere(id, spot);
      setAim(null);
      offerUndo(spot ? 'Marked where you are' : 'Took your marker off', async () => {
        await journal.setHere(before?.id ?? id, before?.at ?? null);
      });
      if (asksHere) back();
    });
  /** What is put on a map while all floors show goes on the top one that has a room there. */
  const placed = ({ x, y }: Spot): Spot =>
    withFloor<Spot>({ x, y }, floor ?? floorAt(inReach(map, { x, y }, null), { x, y }));
  const put = () => {
    const spot = placed(view ?? { x: 0.5, y: 0.5 });
    if (aim?.isHere) return void markHere(spot);
    if (!aim?.pin) return dropAt(spot);
    const { id: pinId, x, y, floor: from } = aim.pin;
    void run(async () => {
      await journal.movePin(pinId, floor === null ? { ...spot, floor: from } : spot);
      setAim(null);
      offerUndo('Moved the pin', () => journal.movePin(pinId, { x, y, floor: from }));
    });
  };
  const takeOff = ({ id: pinId }: ShownPin) =>
    run(async () => {
      await journal.removePin(pinId);
      setPicked(null);
      offerUndo('Took the pin off the map', () => journal.restorePin(pinId));
    });

  const movePin = ({ id: pinId, x, y, floor: from }: ShownPin, to: Spot) =>
    run(async () => {
      await journal.movePin(pinId, { ...to, floor: from });
      offerUndo('Moved the pin', () => journal.movePin(pinId, { x, y, floor: from }));
    });
  const [growFailed, setGrowFailed] = useState(false);
  const [grew, setGrew] = useState(false);
  /** What was drawn on a layer that was off shows from now on. */
  const showLayer = async (kind: DrawTool) => {
    const left = map.offLayers.filter((layer) => kind === 'erase' || layer !== layerFor[kind]);
    if (left.length < map.offLayers.length) await journal.setOffLayers(id, left);
  };
  const drawSave = useToolSave(async (drawing: Drawing, kind: DrawTool) => {
    setGrew(false);
    await journal.draw(id, drawing);
    await showLayer(kind);
  });
  const fogSave = useToolSave((fog: Fog) => journal.cover(id, fog));
  const seen = layers.filter((layer) => !map.offLayers.includes(layer));
  /** Where drawing and rubbing go. */
  const onto = floor ?? workFloor(floorsOn(map));
  const pen = useDrawTool(
    map.drawing ?? { ...grid, shapes: [] },
    drawSave.save,
    isSheet ? 'rooms' : 'pen',
    seen,
    isSheet ? 2 : 0.5,
    async (by, drawing, kind) => {
      try {
        await journal.grow(id, by, drawing);
        await showLayer(kind);
        setGrowFailed(false);
        setGrew(true);
        return true;
      } catch {
        setGrowFailed(true);
        return false;
      }
    },
    onto,
    (spot) => writeOnMap(gameId, id, spot),
  );
  const canvas = map.canvas && writeCanvas(map.canvas);
  const { arrive, refresh } = pen;
  const arrived = useEffectEvent(arrive);
  useLayoutEffect(() => arrived(), [canvas]);
  const refreshed = useEffectEvent(() => refresh(map.drawing ?? { ...grid, shapes: [] }));
  useLayoutEffect(() => refreshed(), [map.drawing]);
  const inUse = mode === 'draw' && pen.kind !== 'erase' ? layerFor[pen.kind] : null;
  const offLayers = map.offLayers.filter((layer) => layer !== inUse);
  const cloth = useFogTool(map.fog ?? covered(grid), onto, fogSave.save);
  const drawing = mode === 'draw' ? pen.drawing : map.drawing;
  // A new floor is there from the moment it is picked, also with nothing on it.
  const floors = [...new Set([...floorsOn({ ...map, drawing }), ...(floor === null ? [] : [floor])])].sort(
    (a, b) => a - b,
  );
  const inHand = mode === 'draw' ? pen : mode === 'fog' ? cloth : null;
  const startMode = (next: 'draw' | 'fog', fog = map.fog) => {
    if (!size) return;
    setPicked(null);
    setAim(null);
    if (next === 'draw') pen.begin(map.drawing ?? { ...grid, shapes: [] });
    else cloth.begin(fog ?? covered(grid));
    // One floor at a time, or nobody could tell where it goes.
    if (floors.length > 1) setFloor(onto);
    setMode(next);
  };
  const addFloor = (next: number) => {
    startMode('draw');
    setFloor(next);
  };
  const newFloors = [
    { label: 'New floor above', floor: Math.max(...floors) + 1 },
    { label: 'New floor below', floor: Math.min(...floors) - 1 },
  ];
  /** Takes back a step, on the floor it was on. */
  const undoDrawing =
    pen.undo &&
    (() => {
      const before = pen.undo?.();
      const [changed] = before ? changedFloors(before.from, before.to) : [];
      if (
        floor !== null &&
        changed !== undefined &&
        !changedFloors(before!.from, before!.to).includes(floor)
      ) {
        setFloor(changed);
      }
    });
  // The last line has to be in the journal before the map is read from there again.
  const done = () => void inHand?.settled().then(() => setMode('look'));
  const turnFogOn = () =>
    run(async () => {
      if (!size) return;
      // The player put those pins there, so they know what is around them.
      const fog = map.pins.reduce((left, at) => rubFog(left, at, 'open'), covered(grid));
      await journal.cover(id, fog);
      startMode('fog', fog);
    });
  const turnFogOff = () =>
    run(async () => {
      const before = map.fog;
      await journal.cover(id, null);
      offerUndo('Turned off the fog', () => journal.cover(id, before));
    });

  const stairs = stairsOn(map, others);
  const goTo = ({ to, toFloor }: (typeof stairs)[number]) => {
    if (!to) return;
    buzz('hold');
    // The floors lie on top of each other, so the way back is where the finger is.
    if (toFloor !== null) return setFloor(toFloor);
    const back = stairsOn(to, others).find((other) => other.to?.id === id);
    router.setParams({
      map: to.id,
      pin: undefined,
      draw: undefined,
      here: undefined,
      near: back && writeSpot(back.spot),
    });
  };
  // Around a door from the list, its card is open already.
  const [doorSpot, setDoorSpot] = useState<{ at: Spot; isLow: boolean } | null>(
    near && doorAt(map.drawing, near) ? { at: near, isLow: false } : null,
  );
  const door = doorSpot && doorAt(map.drawing, doorSpot.at);
  const setDoorTo = (door: Stamp, state: DoorState) =>
    run(async () => {
      const before = map.drawing;
      if (!before) return;
      buzz('tick');
      await journal.draw(id, setDoor(before, door, state));
      offerUndo(`Door: ${doors[state].toLowerCase()}`, () => journal.draw(id, before));
    });
  /** Finds what was tapped. A door shows its states, and stairs go where they lead. */
  const tap = (spot: Spot, isLow: boolean, wide: number) => {
    setDoorSpot(null);
    const { drawing } = map;
    const near = inReach(map, spot, floor);
    const mark = near && shapeAt(near, spot, seen, wide);
    if (drawing && mark && mark.kind === 'stamp' && mark.icon === 'door') {
      buzz('pick');
      return setDoorSpot({ at: spotOf(mark, drawing), isLow });
    }
    const { across, down } = map.drawing ?? { across: 1, down: 1 };
    const found = stairs.find(
      (at) =>
        (floor === null || floorOf(at.stamp) === floor) &&
        Math.hypot((at.spot.x - spot.x) * across, (at.spot.y - spot.y) * down) <= stampReach * wide,
    );
    if (found?.to) goTo(found);
    else if (found) setLinking(found.stamp);
  };
  const leadToFloor = (stamp: Stamp, to: number, isNew = false) =>
    run(async () => {
      const before = map.drawing;
      await journal.draw(id, linkFloors(map, stamp, to));
      if (isNew) return addFloor(to);
      offerUndo(`These stairs lead to floor ${nameFloor(to)}`, () => journal.draw(id, before));
    });
  const leadStairs = (stamp: Stamp, to: GameMap | null) =>
    run(async () => {
      if (to) {
        const changes = linkStairs(map, stamp, to);
        await journal.drawEach(changes);
        const before = changes.map((change) => ({
          id: change.id,
          drawing: change.id === id ? map.drawing : to.drawing,
        }));
        return offerUndo(`These stairs lead to ${to.name}`, () => journal.drawEach(before));
      }
      const added = await journal.add(gameId, '', sheet);
      const made = (await journal.list(gameId)).find((other) => other.id === added);
      if (!made) return;
      await journal.drawEach(linkStairs(map, stamp, made, true));
      // The new floor is ready to draw, with the way back on it.
      router.setParams({ map: added, pin: undefined, here: undefined, near: undefined, draw: '1' });
    });
  const actions = useMapActions(map, () =>
    // Back to the list, past anything that was opened from it.
    router.dismissTo({ pathname: '/game/[id]', params: { id: gameId, tab: 'place' } }),
  );
  const held = menu?.at ?? null;
  const drawn = shapeAt(
    (held && inReach(map, held, floor)) || { ...grid, shapes: [] },
    held ?? { x: 0, y: 0 },
    seen,
    menu?.wide,
  );
  const erase = (shape: Shape) =>
    run(async () => {
      const before = map.drawing;
      if (!before) return;
      await journal.draw(id, { ...before, shapes: before.shapes.filter((other) => other !== shape) });
      offerUndo(`Erased the ${nameOf(shape)}`, () => journal.draw(id, before));
    });
  const moveTo = (shape: Shape, to: number) =>
    run(async () => {
      const before = map.drawing;
      if (!before) return;
      const shapes = before.shapes.map((other) => (other === shape ? withFloor(shape, to) : other));
      await journal.draw(id, { ...before, shapes });
      offerUndo(`Moved the ${nameOf(shape)} to floor ${nameFloor(to)}`, () => journal.draw(id, before));
    });
  const heldStairs = stairs.find(({ stamp }) => drawn && isSame(drawn, stamp));
  /** What can be done at the spot that was held. Everything about the whole map is one tap further. */
  const spotItems = (at: Spot): MenuItem[] => [
    { label: 'Drop a pin here', onPress: () => dropAt(at, menu?.isLow) },
    { label: 'I am here', onPress: () => void markHere(at) },
    ...(heldStairs
      ? [
          {
            label: heldStairs.to ? 'Change where they lead' : 'Choose where they lead',
            onPress: () => setLinking(heldStairs.stamp),
          },
        ]
      : []),
    ...(drawn?.kind === 'stamp' && drawn.icon === 'door'
      ? doorStates
          .filter((state) => state !== stateOf(drawn))
          .map((state) => ({
            label: `Door: ${doors[state].toLowerCase()}`,
            onPress: () => void setDoorTo(drawn, state),
          }))
      : []),
    ...(drawn?.kind === 'label'
      ? [{ label: 'Change the text', onPress: () => writeOnMap(gameId, id, spotOf(drawn, map.drawing!)) }]
      : [{ label: 'Write here', onPress: () => writeOnMap(gameId, id, at) }]),
    ...(drawn && floors.length > 1
      ? floors
          .filter((other) => other !== floorOf(drawn))
          .map((other) => ({
            label: `Move this ${nameOf(drawn)} to floor ${nameFloor(other)}`,
            onPress: () => void moveTo(drawn, other),
          }))
      : []),
    ...(drawn ? [{ label: `Erase this ${nameOf(drawn)}`, onPress: () => void erase(drawn) }] : []),
    { label: 'Draw', onPress: () => startMode('draw') },
    { label: 'Map options', onPress: () => setMenu({ at: null }) },
  ];
  const mapItems: MenuItem[] = [
    // VoiceOver can't tap the stairs in the drawing.
    ...stairs.flatMap((at) =>
      at.to
        ? [
            {
              label: `Stairs to ${at.toFloor === null ? at.to.name : sayFloor(at.toFloor).toLowerCase()}`,
              onPress: () => goTo(at),
            },
          ]
        : [],
    ),
    {
      label: 'Mark where I am',
      onPress: () => {
        setPicked(null);
        if (map.here) setView((now) => ({ ...map.here!, zoom: now?.zoom ?? 2 }));
        setAim({ pin: null, isHere: true });
      },
    },
    ...(map.here ? [{ label: 'Take my marker off', onPress: () => void markHere(null) }] : []),
    { label: 'Set north', onPress: () => setAsksNorth(true) },
    // Draw has a button of its own here.
    ...actions.filter(({ label }) => label !== 'Draw'),
    { label: 'Add a floor', onPress: () => setAddsFloor(true) },
    ...(map.fog
      ? [
          { label: 'Rub away fog', onPress: () => startMode('fog') },
          { label: 'Turn off fog', onPress: () => void turnFogOff() },
        ]
      : [{ label: 'Turn on fog', onPress: () => void turnFogOn() }]),
  ];

  const { fog: rubbed } = cloth;
  const hides = offLayers.join();
  // Only looked at again when something changed, because the map is drawn again at each move.
  const shown = useMemo(
    () =>
      mapOn(
        { ...map, turn, drawing, offLayers, fog: mode === 'fog' ? rubbed : map.fog },
        inHand ? onto : floor,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, drawing, hides, rubbed, mode, onto, floor],
  );
  const under = mode === 'draw' ? nextTo(floors, onto) : null;
  const ghost = under !== null && drawing ? onFloor(drawing, under) : null;

  const title =
    others.length > 1 && !inHand ? (
      <ScrollView
        ref={names}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={inClockStrip && styles.fill}>
        <View accessibilityRole="radiogroup" style={styles.row}>
          {others.map((other) => (
            <View
              key={other.id}
              onLayout={({ nativeEvent }) => {
                // A new map is the last one, past the edge when there are more.
                if (other.id === id) names.current?.scrollTo({ x: nativeEvent.layout.x, animated: false });
              }}>
              <Chip
                role="radio"
                label={other.id === id ? map.name : other.name}
                selected={other.id === id}
                onPress={() => router.setParams({ map: other.id, pin: undefined, draw: undefined })}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    ) : (
      <SlidingText variant="cardTitle" style={inClockStrip && styles.fill}>
        {map.name}
      </SlidingText>
    );

  return (
    <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Dragging the map sideways must not go back. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <StillSheet />
      <CanvasBar title={title} onBack={inHand ? done : back}>
        {inHand ? (
          <>
            <Button
              label="Undo"
              kind="quiet"
              small
              disabled={!inHand.undo}
              onPress={() => (mode === 'draw' ? undoDrawing?.() : inHand.undo?.())}
            />
            {mode === 'draw' && (
              <Button label="Layers" kind="quiet" small onPress={() => setShowsLayers(true)} />
            )}
            <Button label="Done" small onPress={done} />
          </>
        ) : (
          <>
            <Button label="Options" kind="quiet" small onPress={() => setMenu({ at: null })} />
            <Button label="Draw" kind="quiet" small disabled={!size} onPress={() => startMode('draw')} />
            <Button
              label="+ Pin"
              small
              disabled={Boolean(aim)}
              onPress={() => {
                setPicked(null);
                setAim({ pin: null });
              }}
            />
          </>
        )}
      </CanvasBar>
      <FloorRow
        floors={floors}
        picked={inHand ? onto : floor}
        onlyOne={inHand !== null}
        onPick={(next) => {
          setPicked(null);
          setDoorSpot(null);
          setFloor(next);
        }}
      />
      <View style={styles.map}>
        <MapView
          map={shown}
          floor={floors.length > 1 ? (inHand ? onto : floor) : null}
          ghost={ghost}
          tool={inHand?.tool}
          pins={pins && pins.filter((item) => item.id !== aim?.pin?.id)}
          selected={pin?.id ?? null}
          covered={pin && cardEnd?.pin === pin.id && !aim ? cardEnd.y : 0}
          view={view}
          onView={setView}
          focus={focus ?? undefined}
          aim={aim && (aim.isHere ? 'here' : 'manage')}
          onPin={(next, isLow) => {
            setDoorSpot(null);
            setPicked(next && { id: next.id, isLow });
          }}
          onHold={(at, wide, isLow) => setMenu({ at: placed(at), wide, isLow })}
          onTap={tap}
          onHere={() => setMenu({ at: null })}
          onMoveHere={(to) => void markHere(to)}
          onMovePin={(moved, to) => void movePin(moved, to)}
          onTakeOff={(taken) => void (taken ? takeOff(taken) : markHere(null))}
          bin={bin}
        />
        {!inHand && (
          <View pointerEvents="box-none" style={styles.turns}>
            {!map.offLayers.includes('compass') && (
              <Compass
                degrees={northNow}
                // With north up already, the only thing left to want is another north.
                onPress={() => (northNow === 0 ? setAsksNorth(true) : turnTo(-map.north))}
                onHold={() => setAsksNorth(true)}
              />
            )}
            <TurnButtons onLeft={() => turnTo(turn - quarter)} onRight={() => turnTo(turn + quarter)} />
          </View>
        )}
        {!inHand && (aim || pin || door || problem || (map.pins.length === 0 && !map.fog && !map.here)) && (
          <View
            // The card of another pin is measured again.
            key={pin?.id}
            pointerEvents="box-none"
            onLayout={({ nativeEvent: { layout } }) =>
              setCardEnd(pin && picked?.isLow && !aim ? { pin: pin.id, y: layout.y + layout.height } : null)
            }
            style={[
              styles.card,
              (pin ? picked?.isLow : door && doorSpot.isLow) && !aim ? styles.top : { bottom: pageBottom },
            ]}>
            {aim ? (
              <Panel main label={aim.isHere ? 'Where are you?' : aim.pin ? 'Move the pin' : 'New pin'}>
                <AppText>
                  {aim.isHere
                    ? 'Move the map until the marker is where you are.'
                    : 'Move the map until the pin is on the right spot.'}
                </AppText>
                <Problem text={problem} />
                <View style={styles.row}>
                  <View style={styles.fill}>
                    <Button label="Put it here" small onPress={put} />
                  </View>
                  <View style={styles.fill}>
                    <Button
                      label="Cancel"
                      kind="quiet"
                      small
                      onPress={() => (asksHere ? back() : setAim(null))}
                    />
                  </View>
                </View>
              </Panel>
            ) : pin ? (
              <PinCard
                key={pin.id}
                pin={pin}
                problem={problem}
                onMove={() => {
                  // Starts with the pin where it is now.
                  setView((now) => ({ x: pin.x, y: pin.y, zoom: now?.zoom ?? 2 }));
                  setAim({ pin });
                }}
                onRemove={() => takeOff(pin)}
                onClose={() => setPicked(null)}
              />
            ) : door ? (
              <DoorCard
                door={door}
                problem={problem}
                onState={(state) => void setDoorTo(door, state)}
                onNeeds={() => writeOnMap(gameId, id, doorSpot.at, true)}
                onClose={() => setDoorSpot(null)}
              />
            ) : (
              <Panel label={map.pins.length === 0 ? 'No pins yet' : 'Pins'}>
                <AppText>Hold a spot on the map for a pin and more.</AppText>
                <Problem text={problem} />
              </Panel>
            )}
          </View>
        )}
      </View>
      {mode === 'draw' && (
        <Tools
          tools={drawTools}
          kind={pen.kind}
          onKind={(kind) => {
            setGrew(false);
            pen.setKind(kind);
          }}
          hasFailed={drawSave.hasFailed || growFailed}
          about={
            grew
              ? 'The map grew. Two fingers move it.'
              : pen.kind === 'stamps'
                ? pen.stamp === 'text'
                  ? 'Text. Tap where it goes, then type a few words.'
                  : `${stamps[pen.stamp]}. ${stampAbout[pen.stamp] ?? drawAbout.stamps}`
                : drawAbout[pen.kind]
          }
          extra={pen.kind === 'stamps' && <StampPicker picked={pen.stamp} onPick={pen.setStamp} />}
          action={
            pen.kind === 'erase' && {
              label: floors.length > 1 ? 'Erase floor' : 'Erase all',
              isOff: onFloor(pen.drawing, onto).shapes.length === 0,
              onPress: () => pen.change(putFloor(pen.drawing, onto, { ...pen.drawing, shapes: [] })),
            }
          }
        />
      )}
      {mode === 'fog' && (
        <Tools
          tools={fogTools}
          kind={cloth.kind}
          onKind={cloth.setKind}
          hasFailed={fogSave.hasFailed}
          about={fogAbout}
        />
      )}
      {showsLayers && (
        <Menu
          title="Layers"
          closeLabel="Done"
          onClose={() => setShowsLayers(false)}
          items={[{ label: 'Add a floor', onPress: () => setAddsFloor(true) }]}>
          <LayerChips map={{ ...map, offLayers, drawing: pen.drawing }} />
        </Menu>
      )}
      {asksNorth && (
        <NorthMenu
          now={northNow}
          onClose={() => setAsksNorth(false)}
          onPick={(degrees) => {
            const before = map.north;
            void run(async () => {
              await journal.setNorth(id, roundTurn(degrees - turn));
              offerUndo('Set north', () => journal.setNorth(id, before));
            });
          }}
        />
      )}
      {addsFloor && (
        <Menu
          title="Add a floor"
          onClose={() => setAddsFloor(false)}
          items={newFloors.map((next) => ({
            label: next.label,
            onPress: () => (mode === 'draw' ? setFloor(next.floor) : addFloor(next.floor)),
          }))}>
          <AppText variant="small">
            It has the same squares, and the floor beside it shows through while you draw.
          </AppText>
        </Menu>
      )}
      {linking && (
        <Menu
          title="Where do they lead?"
          onClose={() => setLinking(null)}
          items={[
            ...floors
              .filter((other) => other !== floorOf(linking))
              .map((other) => ({ label: sayFloor(other), onPress: () => void leadToFloor(linking, other) })),
            ...newFloors.map((next) => ({
              label: next.label,
              onPress: () => void leadToFloor(linking, next.floor, true),
            })),
            ...others.flatMap((other) =>
              other.id === id || other.pictureId === ''
                ? []
                : [{ label: other.name, onPress: () => void leadStairs(linking, other) }],
            ),
            { label: 'New map', onPress: () => void leadStairs(linking, null) },
          ]}>
          <AppText variant="small">Then a tap on the stairs takes you there.</AppText>
        </Menu>
      )}
      {menu && (
        <Menu title={map.name} items={held ? spotItems(held) : mapItems} onClose={() => setMenu(null)}>
          {!held && <LayerChips map={map} />}
          {!map.fog && !held && (
            <AppText variant="small">
              Fog covers the map and its pins. You rub it away where you&apos;ve been.
            </AppText>
          )}
        </Menu>
      )}
      <TrashBin bin={bin} />
    </View>
  );
}

type ToolsProps<Kind extends string> = {
  tools: Record<Kind, string>;
  kind: Kind;
  onKind: (kind: Kind) => void;
  hasFailed: boolean;
  /** What the finger does now, in a line. */
  about: string;
  extra?: ReactNode;
  action?: { label: string; isOff: boolean; onPress: () => void } | false;
};

/** What the finger does, under the map while drawing. */
function Tools<Kind extends string>({
  tools,
  kind,
  onKind,
  hasFailed,
  about,
  extra,
  action,
}: ToolsProps<Kind>) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  return (
    <View style={[styles.tools, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <Problem text={hasFailed ? 'That didn’t save. Tap Undo and try again.' : null} />
      <View style={[styles.row, styles.about]}>
        <AppText variant="small" style={styles.fill}>
          {about}
        </AppText>
        {action && (
          <Button label={action.label} kind="quiet" small disabled={action.isOff} onPress={action.onPress} />
        )}
      </View>
      {extra}
      <View accessibilityRole="radiogroup" style={styles.row}>
        {(Object.keys(tools) as Kind[]).map((id) => (
          <View key={id} style={styles.fill}>
            <Button
              label={tools[id]}
              kind={id === kind ? 'primary' : 'quiet'}
              small
              accessibilityRole="radio"
              accessibilityState={{ checked: id === kind }}
              aria-checked={id === kind}
              onPress={() => {
                buzz('pick');
                onKind(id);
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Saves what a tool did, and remembers when that failed. */
function useToolSave<T extends unknown[]>(save: (...change: T) => Promise<unknown>) {
  const [hasFailed, setHasFailed] = useState(false);
  return {
    hasFailed,
    save: (...change: T) =>
      save(...change).then(
        () => setHasFailed(false),
        () => setHasFailed(true),
      ),
  };
}

/** One tap each. The name of the picked one is said beside them. */
function StampPicker({
  picked,
  onPick,
}: {
  picked: StampIcon | 'text';
  onPick: (icon: StampIcon | 'text') => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={styles.stamps}>
      {stampIcons.map((icon) => (
        <Pressable
          key={icon}
          accessibilityRole="radio"
          accessibilityLabel={stamps[icon]}
          accessibilityState={{ checked: icon === picked }}
          aria-checked={icon === picked}
          onPress={() => {
            buzz('pick');
            onPick(icon);
          }}
          style={[styles.stamp, icon === picked && { backgroundColor: colors.selected }]}>
          <Svg width={22} height={20} viewBox="0 0 11 10">
            <Path
              d={stampPaths[icon]}
              fillRule="evenodd"
              fill={icon === picked ? colors.onSelected : colors.text}
            />
          </Svg>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel="Text"
        accessibilityState={{ checked: picked === 'text' }}
        aria-checked={picked === 'text'}
        onPress={() => {
          buzz('pick');
          onPick('text');
        }}
        style={[styles.stamp, picked === 'text' && { backgroundColor: colors.selected }]}>
        <AppText style={picked === 'text' && { color: colors.onSelected }}>Aa</AppText>
      </Pressable>
    </View>
  );
}

const drawTools: Record<DrawTool, string> = { rooms: 'Rooms', pen: 'Pen', stamps: 'Stamps', erase: 'Erase' };
/** Where each tool's work goes, so nobody has to pick a layer first. */
const layerFor = { rooms: 'floors', pen: 'lines', stamps: 'stamps' } as const;
const drawAbout: Record<DrawTool, string> = {
  rooms: 'Draw around a space for a room, or a line for a hallway. It snaps to the squares.',
  pen: 'Draw anything. It stays the way you drew it.',
  stamps: 'Tap the map to put one.',
  erase: 'Rub over what you want gone.',
};
const stampAbout: Partial<Record<StampIcon, string>> = {
  door: 'Tap to put one. Tap it again for open, locked or can’t get in.',
  stairs: 'Tap to put them. Once you’re done, tap them to choose where they lead.',
};
const shapeNames: Record<Exclude<Shape['kind'], 'stamp'>, string> = {
  label: 'text',
  pen: 'line',
  room: 'room',
  area: 'room',
  path: 'hallway',
};
const fogTools: Record<FogTool, string> = { open: 'Rub away', covered: 'Cover again' };
const fogAbout = 'Fog covers the map and its pins. Rub it away where you’ve been.';

const nameOf = (shape: Shape) =>
  shape.kind === 'stamp' ? stamps[shape.icon].toLowerCase() : shapeNames[shape.kind];

type CardProps = {
  pin: ShownPin;
  problem: string | null;
  onMove: () => void;
  onRemove: () => void;
  onClose: () => void;
};

/** What a pin stands for, and what can be done with it here. */
function PinCard({ pin: { facts }, problem, onMove, onRemove, onClose }: CardProps) {
  const styles = useStyles(makeStyles);
  const { record, label, what, about, done } = facts;
  const gameId =
    record.kind === 'place'
      ? record.place.gameId
      : record.kind === 'person'
        ? record.person.gameId
        : record.entry.gameId;
  const entries = useEntries(gameId) ?? [];
  const { toggle, failed } = useEntryActions(entries);
  const open = () => {
    if (record.kind === 'place') openPlace(gameId, record.place.id);
    else if (record.kind === 'person') openPerson(gameId, record.person.id);
    else openRead({ id: gameId, entry: record.entry.id });
  };
  /** Its name and kind are in the journal, so that is what changes. */
  const edit = () => {
    if (record.kind === 'place') writePlace(gameId, { place: record.place.id });
    else if (record.kind === 'person') writePerson(gameId, record.person.id);
    else writeEntry({ id: gameId, entry: record.entry.id });
  };
  /** The shared form for a note, about the same thing as the pin. */
  const write = () =>
    writeEntry({
      id: gameId,
      ...(record.kind === 'place'
        ? { place: record.place.id }
        : record.kind === 'person'
          ? { person: record.person.id }
          : { about: record.entry.id }),
    });
  const entry =
    record.kind === 'entry' && (record.entry.kind === 'todo' || canSolve(record.entry)) ? record.entry : null;
  return (
    <Panel main label={what} note={done ? 'Finished' : undefined}>
      <View style={styles.row}>
        <View style={styles.fill}>
          <AppText numberOfLines={3}>{label}</AppText>
          {about !== '' && <AppText variant="small">{about}</AppText>}
        </View>
        {entry && (
          <Button
            label={done ? 'Open again' : doneWord(entry)}
            kind="quiet"
            small
            onPress={() => void toggle(entry)}
          />
        )}
      </View>
      <Problem text={failed ? "That didn't save. Try again." : problem} />
      <View style={styles.row}>
        <View style={styles.fill}>
          <Button label="+ Note" small accessibilityLabel={`Write a note about ${label}`} onPress={write} />
        </View>
        <View style={styles.fill}>
          <Button label="Edit" kind="quiet" small accessibilityLabel={`Edit ${label}`} onPress={edit} />
        </View>
        <View style={styles.fill}>
          <Button label="Open" kind="quiet" small accessibilityLabel={`Open ${label}`} onPress={open} />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.fill}>
          <Button label="Move" kind="quiet" small accessibilityLabel="Move the pin" onPress={onMove} />
        </View>
        <View style={styles.fill}>
          <Button
            label="Remove"
            kind="quiet"
            small
            accessibilityLabel="Remove the pin"
            accessibilityHint="Only takes it off the map. It stays in your journal."
            onPress={onRemove}
          />
        </View>
        <View style={styles.fill}>
          <Button label="Close" kind="quiet" small onPress={onClose} />
        </View>
      </View>
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    fill: { flex: 1 },
    map: { flex: 1 },
    // As tall with a button in it as without, so the map keeps its place.
    about: { minHeight: 44 },
    stamps: { flexDirection: 'row', borderWidth, borderColor: colors.line },
    stamp: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
    tools: {
      paddingHorizontal: space.md,
      paddingTop: space.md,
      gap: space.sm,
      borderTopWidth: borderWidth,
      borderColor: colors.mainLine,
    },
    turns: {
      position: 'absolute',
      left: space.sm,
      top: space.sm,
      zIndex: 2,
      alignItems: 'center',
      gap: space.sm,
    },
    // Narrow enough to leave the middle free on a wide page, where the thing it is about can be.
    card: { position: 'absolute', left: space.md, right: space.md, maxWidth: 380, zIndex: 3 },
    top: { top: space.md },
  });
