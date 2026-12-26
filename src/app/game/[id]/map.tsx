import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { CanvasBar } from '@/components/canvas-bar';
import { Chip } from '@/components/chip';
import { DoorCard } from '@/components/door-card';
import { Compass } from '@/components/compass';
import { doneWord, useEntryActions, writeEntry } from '@/components/entries';
import { Problem, useSave } from '@/components/form-screen';
import { HiddenNotice } from '@/components/hidden';
import { LayerChips } from '@/components/layer-chips';
import { useMapActions } from '@/components/map-menu';
import { usePinFacts, type ShownPin } from '@/components/map-pin';
import { useDrawTool, useFogTool, type FogTool } from '@/components/map-tools';
import { MapView, useGround } from '@/components/map-view';
import { Menu, type MenuItem } from '@/components/menu';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { stampPaths } from '@/components/stamp-icons';
import { StillSheet } from '@/components/still-sheet';
import { useUndo } from '@/components/undo';
import { backTo, openPerson, openPlace, openPlaces, writeOnMap } from '@/components/world-links';
import { layers, shapeAt, stampReach, type Drawing, type DrawTool, type Shape } from '@/domain/drawing';
import { gridOn, writeCanvas } from '@/domain/canvas';
import { doorAt } from '@/domain/map-words';
import { canSolve } from '@/domain/finds';
import { covered, isExplored, rubFog, type Fog } from '@/domain/fog';
import {
  doors,
  doorStates,
  setDoor,
  spotOf,
  stateOf,
  type DoorState,
  isSame,
  linkStairs,
  stairsOn,
  stampIcons,
  stamps,
  type Stamp,
  type StampIcon,
} from '@/domain/stamps';
import {
  readSpot,
  readSheet,
  sheet,
  sheetSize,
  turnNorth,
  writeSpot,
  type GameMap,
  type MapView as Where,
  type Spot,
} from '@/domain/map';
import { buzz } from '@/state/feel';
import { useEntries, useJournal, useMaps, useRevealed } from '@/state/journal-provider';
import { keepLastMap } from '@/state/last-map';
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
  const { problem, run } = useSave();
  const { inClockStrip } = useLayout();
  const back = () => backTo(() => openPlaces(gameId));
  const [view, setView] = useState<Where>();
  const [picked, setPicked] = useState<{ id: string; isLow: boolean } | null>(
    startPin ? { id: startPin, isLow: false } : null,
  );
  const [aim, setAim] = useState<Aim | null>(asksHere ? { pin: null, isHere: true } : null);
  const names = useRef<ScrollViewInstance>(null);
  // Marking a spot later must not move the map.
  const [focus] = useState(() => map.pins.find((item) => item.id === startPin) ?? near ?? map.here);
  const [mode, setMode] = useState<'look' | 'draw' | 'fog'>(startsDrawing ? 'draw' : 'look');
  /** The options of the map, and of what is at a spot when that was held. */
  const [menu, setMenu] = useState<{ at: Spot | null; wide?: number } | null>(null);
  /** Stairs that are about to lead somewhere. */
  const [linking, setLinking] = useState<Stamp | null>(null);
  const [showsLayers, setShowsLayers] = useState(false);
  useEffect(() => keepLastMap(gameId, id), [gameId, id]);
  const { size } = useGround(map.pictureId, map.canvas);
  const grid = gridOn(size ?? sheetSize, map.canvas);
  const isSheet = readSheet(map.pictureId) !== null;
  const pins = find?.(map.pins) ?? null;
  const pin = pins?.find((item) => item.id === picked?.id);

  const dropAt = ({ x, y }: Spot) => {
    setPicked(null);
    setAim(null);
    router.push({
      pathname: '/game/[id]/pin',
      params: { id: gameId, map: id, x: String(x), y: String(y) },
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
  const put = () => {
    const spot = view ?? { x: 0.5, y: 0.5 };
    if (aim?.isHere) return void markHere(spot);
    if (!aim?.pin) return dropAt(spot);
    const { id: pinId, x, y } = aim.pin;
    void run(async () => {
      await journal.movePin(pinId, spot);
      setAim(null);
      offerUndo('Moved the pin', () => journal.movePin(pinId, { x, y }));
    });
  };
  const takeOff = ({ id: pinId }: ShownPin) =>
    run(async () => {
      await journal.removePin(pinId);
      setPicked(null);
      offerUndo('Took the pin off the map', () => journal.restorePin(pinId));
    });

  const movePin = ({ id: pinId, x, y }: ShownPin, to: Spot) =>
    run(async () => {
      await journal.movePin(pinId, to);
      offerUndo('Moved the pin', () => journal.movePin(pinId, { x, y }));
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
  const cloth = useFogTool(map.fog ?? covered(grid), fogSave.save);
  const inHand = mode === 'draw' ? pen : mode === 'fog' ? cloth : null;
  const startMode = (next: 'draw' | 'fog', fog = map.fog) => {
    if (!size) return;
    setPicked(null);
    setAim(null);
    if (next === 'draw') pen.begin(map.drawing ?? { ...grid, shapes: [] });
    else cloth.begin(fog ?? covered(grid));
    setMode(next);
  };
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
  const goTo = ({ to }: (typeof stairs)[number]) => {
    if (!to) return;
    buzz('hold');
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
    const mark = drawing && isExplored(map.fog, spot) && shapeAt(drawing, spot, seen, wide);
    if (mark && mark.kind === 'stamp' && mark.icon === 'door') {
      buzz('pick');
      return setDoorSpot({ at: spotOf(mark, drawing), isLow });
    }
    const { across, down } = map.drawing ?? { across: 1, down: 1 };
    const found = stairs.find(
      (at) => Math.hypot((at.spot.x - spot.x) * across, (at.spot.y - spot.y) * down) <= stampReach * wide,
    );
    if (found?.to) goTo(found);
    else if (found) setLinking(found.stamp);
  };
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
  const drawn =
    held && map.drawing && isExplored(map.fog, held) ? shapeAt(map.drawing, held, seen, menu?.wide) : null;
  const erase = (shape: Shape) =>
    run(async () => {
      const before = map.drawing;
      if (!before) return;
      await journal.draw(id, { ...before, shapes: before.shapes.filter((other) => other !== shape) });
      offerUndo(`Erased the ${nameOf(shape)}`, () => journal.draw(id, before));
    });
  const heldStairs = stairs.find(({ stamp }) => drawn && isSame(drawn, stamp));
  /** What can be done at the spot that was held. Everything about the whole map is one tap further. */
  const spotItems = (at: Spot): MenuItem[] => [
    { label: 'Drop a pin here', onPress: () => dropAt(at) },
    { label: 'I am here', onPress: () => void markHere(at) },
    ...(heldStairs
      ? [
          {
            label: heldStairs.to ? 'Change where they lead' : 'Link to a floor',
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
    ...(drawn ? [{ label: `Erase this ${nameOf(drawn)}`, onPress: () => void erase(drawn) }] : []),
    { label: 'Draw', onPress: () => startMode('draw') },
    { label: 'Map options', onPress: () => setMenu({ at: null }) },
  ];
  const mapItems: MenuItem[] = [
    // VoiceOver can't tap the stairs in the drawing.
    ...stairs.flatMap((at) => (at.to ? [{ label: `Stairs to ${at.to.name}`, onPress: () => goTo(at) }] : [])),
    {
      label: 'Mark where I am',
      onPress: () => {
        setPicked(null);
        if (map.here) setView((now) => ({ ...map.here!, zoom: now?.zoom ?? 2 }));
        setAim({ pin: null, isHere: true });
      },
    },
    ...(map.here ? [{ label: 'Take my marker off', onPress: () => void markHere(null) }] : []),
    // Draw has a button of its own here.
    ...actions.filter(({ label }) => label !== 'Draw'),
    ...(map.fog
      ? [
          { label: 'Rub away fog', onPress: () => startMode('fog') },
          { label: 'Turn off fog', onPress: () => void turnFogOff() },
        ]
      : [{ label: 'Turn on fog', onPress: () => void turnFogOn() }]),
  ];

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
      <AppText variant="cardTitle" numberOfLines={1} style={inClockStrip && styles.fill}>
        {map.name}
      </AppText>
    );

  return (
    <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Dragging the map sideways must not go back. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <StillSheet />
      <CanvasBar title={title} onBack={inHand ? done : back}>
        {inHand ? (
          <>
            <Button label="Undo" kind="quiet" small disabled={!inHand.undo} onPress={() => inHand.undo?.()} />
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
      <View style={styles.map}>
        <MapView
          map={{
            ...map,
            offLayers,
            ...(mode === 'draw' && { drawing: pen.drawing }),
            ...(mode === 'fog' && { fog: cloth.fog }),
          }}
          tool={inHand?.tool}
          pins={pins && pins.filter((item) => item.id !== aim?.pin?.id)}
          selected={pin?.id ?? null}
          view={view}
          onView={setView}
          focus={focus ?? undefined}
          aim={aim && (aim.isHere ? 'here' : 'manage')}
          onPin={(next, isLow) => {
            setDoorSpot(null);
            setPicked(next && { id: next.id, isLow });
          }}
          onHold={(at, wide) => setMenu({ at, wide })}
          onTap={tap}
          onHere={() => setMenu({ at: null })}
          onMoveHere={(to) => void markHere(to)}
          onMovePin={(moved, to) => void movePin(moved, to)}
        />
        {!inHand && !map.offLayers.includes('compass') && (
          <Compass
            degrees={map.north}
            onTurn={() =>
              void run(async () => {
                buzz('pick');
                await journal.setNorth(id, turnNorth(map.north));
              })
            }
          />
        )}
        {!inHand && (aim || pin || door || problem || (map.pins.length === 0 && !map.fog && !map.here)) && (
          <View
            pointerEvents="box-none"
            style={[
              styles.card,
              (pin ? picked?.isLow : door && doorSpot.isLow) && !aim ? styles.top : styles.bottom,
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
              label: 'Erase all',
              isOff: pen.drawing.shapes.length === 0,
              onPress: () => pen.change({ ...pen.drawing, shapes: [] }),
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
        <Menu title="Layers" closeLabel="Done" onClose={() => setShowsLayers(false)}>
          <LayerChips map={{ ...map, offLayers, drawing: pen.drawing }} />
        </Menu>
      )}
      {linking && (
        <Menu
          title="Where do they lead?"
          onClose={() => setLinking(null)}
          items={[
            ...others.flatMap((other) =>
              other.id === id || other.pictureId === ''
                ? []
                : [{ label: other.name, onPress: () => void leadStairs(linking, other) }],
            ),
            { label: 'New floor', onPress: () => void leadStairs(linking, null) },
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
  stairs: 'Tap to put them. Once you’re done, tap them to link a floor.',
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
    else writeEntry({ id: gameId, entry: record.entry.id });
  };
  const entry =
    record.kind === 'entry' && (record.entry.kind === 'todo' || canSolve(record.entry)) ? record.entry : null;
  return (
    <Panel main label={what} note={done ? 'Finished' : undefined}>
      <View>
        <AppText numberOfLines={3}>{label}</AppText>
        {about !== '' && <AppText variant="small">{about}</AppText>}
      </View>
      <Problem text={failed ? "That didn't save. Try again." : problem} />
      <View style={styles.row}>
        <View style={styles.fill}>
          <Button label="Open" small accessibilityLabel={`Open ${label}`} onPress={open} />
        </View>
        {entry && (
          <View style={styles.fill}>
            <Button
              label={done ? 'Open again' : doneWord(entry)}
              kind="quiet"
              small
              onPress={() => void toggle(entry)}
            />
          </View>
        )}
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
    // Narrow enough to leave the middle free on a wide page, where the thing it is about can be.
    card: { position: 'absolute', left: space.md, right: space.md, maxWidth: 380, zIndex: 3 },
    top: { top: space.md },
    bottom: { bottom: space.lg },
  });
