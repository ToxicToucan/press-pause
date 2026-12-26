import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { CanvasBar } from '@/components/canvas-bar';
import { Chip } from '@/components/chip';
import { doneWord, useEntryActions, writeEntry } from '@/components/entries';
import { Problem, useSave } from '@/components/form-screen';
import { HiddenNotice } from '@/components/hidden';
import { usePinFacts, type ShownPin } from '@/components/map-pin';
import { useDrawTool, useFogTool, type FogTool } from '@/components/map-tools';
import { MapView, useGround } from '@/components/map-view';
import { Menu } from '@/components/menu';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { StillSheet } from '@/components/still-sheet';
import { useUndo } from '@/components/undo';
import { backTo, openPerson, openPlace, openPlaces, writeMap } from '@/components/world-links';
import { emptyDrawing, type Drawing, type DrawTool } from '@/domain/drawing';
import { canSolve } from '@/domain/finds';
import { fullFog, rubFog, type Fog } from '@/domain/fog';
import { sheetSize, type GameMap, type MapView as Where, type Spot } from '@/domain/map';
import { buzz } from '@/state/feel';
import { useEntries, useJournal, useMaps, useRevealed } from '@/state/journal-provider';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { maxReadingWidth, useLayout, useScreenInsets } from '@/theme/layout';

export default function MapScreen() {
  const {
    id,
    map: mapId,
    pin,
    draw,
  } = useLocalSearchParams<{ id: string; map: string; pin?: string; draw?: string }>();
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  const revealed = useRevealed('map', saved);
  const { record: map } = revealed;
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
  return <MapPage key={map.id} map={map} others={maps} startPin={pin} startsDrawing={draw === '1'} />;
}

/** The middle of the screen picks a spot: for a new pin when `pin` is null, or to move one. */
type Aim = { pin: ShownPin | null };

type PageProps = { map: GameMap; others: GameMap[]; startPin?: string; startsDrawing: boolean };

function MapPage({ map, others, startPin, startsDrawing }: PageProps) {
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
  const [aim, setAim] = useState<Aim | null>(null);
  const names = useRef<ScrollViewInstance>(null);
  const [mode, setMode] = useState<'look' | 'draw' | 'fog'>(startsDrawing ? 'draw' : 'look');
  const [showsMenu, setShowsMenu] = useState(false);
  const { size } = useGround(map.pictureId);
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
  const put = () => {
    const spot = view ?? { x: 0.5, y: 0.5 };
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
  const drawSave = useToolSave((drawing: Drawing) => journal.draw(id, drawing));
  const fogSave = useToolSave((fog: Fog) => journal.cover(id, fog));
  const pen = useDrawTool(map.drawing ?? emptyDrawing(size ?? sheetSize), drawSave.save);
  const cloth = useFogTool(map.fog ?? fullFog(size ?? sheetSize), fogSave.save);
  const inHand = mode === 'draw' ? pen : mode === 'fog' ? cloth : null;
  const startMode = (next: 'draw' | 'fog', fog = map.fog) => {
    if (!size) return;
    setPicked(null);
    setAim(null);
    if (next === 'draw') pen.begin(map.drawing ?? emptyDrawing(size));
    else cloth.begin(fog ?? fullFog(size));
    setMode(next);
  };
  // The last line has to be in the journal before the map is read from there again.
  const done = () => void inHand?.settled().then(() => setMode('look'));
  const turnFogOn = () =>
    run(async () => {
      if (!size) return;
      // The player put those pins there, so they know what is around them.
      const fog = map.pins.reduce((left, at) => rubFog(left, at, 'open'), fullFog(size));
      await journal.cover(id, fog);
      startMode('fog', fog);
    });
  const turnFogOff = () =>
    run(async () => {
      const before = map.fog;
      await journal.cover(id, null);
      offerUndo('Turned off the fog', () => journal.cover(id, before));
    });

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
            <Button label="Done" small onPress={done} />
          </>
        ) : (
          <>
            <Button label="Edit" kind="quiet" small onPress={() => setShowsMenu(true)} />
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
            ...(mode === 'draw' && { drawing: pen.drawing }),
            ...(mode === 'fog' && { fog: cloth.fog }),
          }}
          tool={inHand?.tool}
          pins={pins && pins.filter((item) => item.id !== aim?.pin?.id)}
          selected={pin?.id ?? null}
          view={view}
          onView={setView}
          focus={map.pins.find((item) => item.id === startPin)}
          aiming={Boolean(aim)}
          onPin={(next, isLow) => setPicked(next && { id: next.id, isLow })}
          onHold={dropAt}
          onMovePin={(moved, to) => void movePin(moved, to)}
        />
        {!inHand && (aim || pin || problem || (map.pins.length === 0 && !map.fog)) && (
          <View
            pointerEvents="box-none"
            style={[styles.card, picked?.isLow && !aim ? styles.top : styles.bottom]}>
            {aim ? (
              <Panel main label={aim.pin ? 'Move the pin' : 'New pin'}>
                <AppText>Move the map until the pin is on the right spot.</AppText>
                <Problem text={problem} />
                <View style={styles.row}>
                  <View style={styles.fill}>
                    <Button label="Put it here" small onPress={put} />
                  </View>
                  <View style={styles.fill}>
                    <Button label="Cancel" kind="quiet" small onPress={() => setAim(null)} />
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
            ) : (
              <Panel label={map.pins.length === 0 ? 'No pins yet' : 'Pins'}>
                <AppText>Hold a spot on the map to drop a pin there.</AppText>
                <Problem text={problem} />
              </Panel>
            )}
          </View>
        )}
      </View>
      {mode === 'draw' && (
        <Tools tools={drawTools} kind={pen.kind} onKind={pen.setKind} hasFailed={drawSave.hasFailed} />
      )}
      {mode === 'fog' && (
        <Tools tools={fogTools} kind={cloth.kind} onKind={cloth.setKind} hasFailed={fogSave.hasFailed} />
      )}
      {showsMenu && (
        <Menu
          title={map.name}
          items={[
            { label: 'Draw on it', onPress: () => startMode('draw') },
            { label: 'Name and picture', onPress: () => writeMap(gameId, { map: id }) },
            ...(map.fog
              ? [
                  { label: 'Rub away fog', onPress: () => startMode('fog') },
                  { label: 'Turn off fog', onPress: () => void turnFogOff() },
                ]
              : [{ label: 'Turn on fog', onPress: () => void turnFogOn() }]),
          ]}
          onClose={() => setShowsMenu(false)}>
          {!map.fog && (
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
};

/** What the finger does, under the map while drawing. */
function Tools<Kind extends string>({ tools, kind, onKind, hasFailed }: ToolsProps<Kind>) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  return (
    <View style={[styles.tools, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <Problem text={hasFailed ? 'That didn’t save. Tap Undo and try again.' : null} />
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
function useToolSave<T>(save: (value: T) => Promise<unknown>) {
  const [hasFailed, setHasFailed] = useState(false);
  return {
    hasFailed,
    save: (value: T) =>
      save(value).then(
        () => setHasFailed(false),
        () => setHasFailed(true),
      ),
  };
}

const drawTools: Record<DrawTool, string> = { pen: 'Pen', room: 'Room', path: 'Path', erase: 'Erase' };
const fogTools: Record<FogTool, string> = { open: 'Rub away', covered: 'Cover again' };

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
    tools: {
      paddingHorizontal: space.md,
      paddingTop: space.md,
      gap: space.sm,
      borderTopWidth: borderWidth,
      borderColor: colors.mainLine,
    },
    card: { position: 'absolute', left: space.md, right: space.md, maxWidth: maxReadingWidth, zIndex: 3 },
    top: { top: space.md },
    bottom: { bottom: space.lg },
  });
