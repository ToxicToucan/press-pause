/** The maps of a game, on its Maps and Journal tabs. */

import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { floorOf, floorsOn, nameFloor } from '@/domain/maps/floors';
import { pinsOn, type GameMap, type PinTarget } from '@/domain/maps/map';
import { useMaps, usePlaces } from '@/state/records';
import { keepLastMap, lastFloor, lastMap } from '@/state/last-map';

import { AppText } from '@/components/ui/app-text';
import { useHold } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { Chip, SideChips } from '@/components/ui/chip';
import { useShakeThenHold } from '@/components/touch/motion';
import { LinkRow } from '@/components/ui/link-row';
import { MapMenu, useMapActions } from './map-menu';
import { usePinFacts } from './map-pin';
import { MapPeek } from './map-view';
import { Panel } from '@/components/page/panel';
import { PretendArt } from './pretend-map';
import { markOnMap, openMap, writeMap } from '@/components/journal/game-routes';

const countPins = (count: number) => (count > 0 ? `${count} ${count === 1 ? 'pin' : 'pins'}` : undefined);

type BoxProps = { gameId: string };

/** The map in view: the one picked last, the one the player is on, or the first. */
function useShownMap(gameId: string) {
  const maps = useMaps(gameId);
  const [picked, setPicked] = useState<string>();
  const wanted = picked ?? lastMap(gameId) ?? maps?.find(({ here }) => here)?.id;
  const onPick = (id: string) => {
    keepLastMap(gameId, id);
    setPicked(id);
  };
  return { maps, map: maps?.find(({ id }) => id === wanted) ?? maps?.[0], onPick };
}

/** One map of a game in view, with the others a tap away. Nothing until there is one. */
export function MapsBox({ gameId }: BoxProps) {
  const { maps, map, onPick } = useShownMap(gameId);
  if (!maps || !map) return null;
  return (
    <MapsPanel map={map} others={maps} onPick={onPick}>
      {(showOptions) => (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              label="Options"
              kind="quiet"
              accessibilityLabel={`Options for ${map.name}`}
              onPress={showOptions}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="+ Map" kind="quiet" onPress={() => writeMap(gameId)} />
          </View>
        </View>
      )}
    </MapsPanel>
  );
}

/** A quick look at the maps on the journal, and the way to everything else about places. */
export function JournalMaps({ gameId, onPlaces }: BoxProps & { onPlaces: () => void }) {
  const { maps, map, onPick } = useShownMap(gameId);
  const places = usePlaces(gameId);
  if (!maps || !places) return null;
  const all = places.length > 0 && (
    <LinkRow label="Places" value={String(places.length)} onPress={onPlaces} />
  );
  if (!map) return <PretendMap gameId={gameId}>{all}</PretendMap>;
  return (
    <MapsPanel map={map} others={maps} onPick={onPick}>
      {() => all}
    </MapsPanel>
  );
}

type PanelProps = {
  map: GameMap;
  others: GameMap[];
  onPick: (id: string) => void;
  /** What is under the map. */
  children: (showOptions: () => void) => ReactNode;
};

/** The window with the map in view. */
function MapsPanel({ map, others, onPick, children }: PanelProps) {
  const { gameId } = map;
  const find = usePinFacts(gameId);
  const [showsMenu, setShowsMenu] = useState(false);
  const actions = useMapActions(map);
  // In a box that can be moved, holding lifts the box, and holding on opens its menu.
  const lift = useHold();
  const held = useShakeThenHold(() => setShowsMenu(true));
  if (!find) return null;
  const pins = find(map.pins);
  const floor = map.here ? floorOf(map.here) : (lastFloor(map.id) ?? null);
  return (
    <Panel
      label="Maps"
      note={String(others.length)}
      menu={[...actions, { label: 'New map', onPress: () => writeMap(gameId) }]}>
      {others.length > 1 && (
        <SideChips accessibilityRole="radiogroup">
          {others.map(({ id, name }) => (
            <Chip key={id} role="radio" label={name} selected={id === map.id} onPress={() => onPick(id)} />
          ))}
        </SideChips>
      )}
      <Animated.View style={!lift && held.style}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[map.name, countPins(pins.length)].filter(Boolean).join(', ')}
          accessibilityActions={[{ name: 'options', label: 'Options' }]}
          onAccessibilityAction={() => setShowsMenu(true)}
          onPress={() => openMap(gameId, map.id)}
          onLongPress={lift ?? held.hold}
          style={({ pressed }) => pressed && { opacity: 0.6 }}>
          {map.pictureId !== '' && (
            <MapPeek
              key={map.id}
              map={map}
              pins={pins}
              at={map.here ?? undefined}
              floor={floor}
              icon="here"
              height={200}
            />
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8 }}>
            <AppText style={{ flexShrink: 1 }}>{map.name}</AppText>
            <AppText variant="small">
              {map.here
                ? floorsOn(map).length > 1
                  ? `You are here, floor ${nameFloor(floorOf(map.here))}`
                  : 'You are here'
                : countPins(pins.length)}
            </AppText>
          </View>
        </Pressable>
      </Animated.View>
      {children(() => setShowsMenu(true))}
      {showsMenu && <MapMenu map={map} onClose={() => setShowsMenu(false)} />}
    </Panel>
  );
}

/** On the page after I'm done: one tap to leave a marker for next time. Nothing without a map. */
export function MarkSpot({ gameId }: BoxProps) {
  const { map } = useShownMap(gameId);
  if (!map || map.pictureId === '') return null;
  return (
    <Button
      label={map.here ? 'Move my marker on the map' : 'Mark where I am on the map'}
      kind="quiet"
      onPress={() => markOnMap(gameId, map.id)}
    />
  );
}

/** For a game without a map: one that is clearly made up, and a tap away from a real one. */
export function PretendMap({ gameId, children }: PropsWithChildren<BoxProps>) {
  const hold = useHold();
  return (
    <Panel label="Maps">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a map"
        accessibilityHint="Draw one, find one online, or choose a picture"
        onPress={() => writeMap(gameId)}
        onLongPress={hold}
        style={({ pressed }) => [{ gap: 8 }, pressed && { opacity: 0.6 }]}>
        <PretendArt />
        <AppText variant="small">Tap to add a map.</AppText>
      </Pressable>
      {children}
    </Panel>
  );
}

/** Where one thing is on the maps, for its own page. Nothing when it has no pin. */
export function OnTheMap({ gameId, kind, id }: PinTarget & { gameId: string }) {
  const maps = useMaps(gameId);
  const find = usePinFacts(gameId);
  const found = pinsOn(maps ?? [], { kind, id });
  if (!find || found.length === 0) return null;
  return (
    <Panel label="On the map">
      {found.map(({ map, pin }) => (
        <Pressable
          key={pin.id}
          accessibilityRole="button"
          accessibilityLabel={`Show it on ${map.name}`}
          onPress={() => openMap(gameId, map.id, pin.id)}
          style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <MapPeek map={map} at={pin} icon={find([pin])[0]?.facts.icon} height={150} />
          <AppText variant="small" style={{ paddingTop: 8 }}>
            {map.name}
          </AppText>
        </Pressable>
      ))}
    </Panel>
  );
}
