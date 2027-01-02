/** A map in Focus Mode: to look at, and to say where the player is. Drawing is on the page of the map. */

import { use, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { floorAt, floorOf, floorsOn, inReach, mapOn, withFloor } from '@/domain/maps/floors';
import type { GameMap, MapView as Where, Spot } from '@/domain/maps/map';
import { useJournal } from '@/state/journal-context';
import { keepLastFloor, lastFloor } from '@/state/last-map';
import { useRevealed } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Menu } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';
import { openMap } from '@/components/journal/game-routes';
import { HiddenNotice } from '@/components/journal/spoilers';
import { FloorRow } from '@/components/maps/floor-row';
import { usePinFacts } from '@/components/maps/map-pin';
import { MapView, type MapZoom } from '@/components/maps/map-view';
import { PretendMap, useShownMap } from '@/components/maps/maps-box';
import { PinCard } from '@/components/maps/pin-card';
import { Problem, useSave } from '@/components/page/form-screen';
import { RestContext, useIsResting } from './rest';

/** The Map tab: the map in view, and a list to pick another. */
export function MapPane({ gameId }: { gameId: string }) {
  const { maps, map, onPick } = useShownMap(gameId);
  const isResting = useIsResting();
  if (!maps) return null;
  if (!map) {
    return (
      <ScrollView contentContainerStyle={styles.words}>
        <PretendMap gameId={gameId} />
      </ScrollView>
    );
  }
  return (
    <View style={styles.fill}>
      {!isResting && maps.length > 1 && (
        <View style={styles.bar}>
          <Dropdown
            label="Map"
            options={maps.map(({ id, name }) => ({ id, label: name }))}
            value={map.id}
            onChange={onPick}
          />
        </View>
      )}
      <OneMap key={map.id} map={map} maps={maps} onPick={onPick} />
    </View>
  );
}

type Props = { map: GameMap; maps: GameMap[]; onPick: (id: string) => void };

function OneMap({ map: saved, maps, onPick }: Props) {
  const revealed = useRevealed('map', saved);
  const map = revealed.record;
  if (!map) return null;
  if (saved.hidden.length > 0 && !revealed.isOpen && map.pictureId === '') {
    return (
      <View style={styles.words}>
        <HiddenNotice kind="map" record={saved} revealed={revealed} />
      </View>
    );
  }
  return <MapHere map={map} maps={maps} onPick={onPick} />;
}

/** The map with its pins, and the marker for where the player is. */
function MapHere({ map, maps, onPick }: Props) {
  const { id, gameId } = map;
  const { maps: journal } = useJournal();
  const offerUndo = useUndo();
  const { problem, run } = useSave();
  const { isResting, onEmptyTap } = use(RestContext);
  const find = usePinFacts(gameId);
  const zoom = useRef<MapZoom>(null);
  const [view, setView] = useState<Where>();
  const [picked, setPicked] = useState<{ id: string; isLow: boolean } | null>(null);
  /** The map moves under the marker until the player puts it down. */
  const [isAiming, setIsAiming] = useState(false);
  const [held, setHeld] = useState<Spot | null>(null);
  // Marking a spot later must not move the map.
  const [focus] = useState(() => map.here ?? undefined);
  const floors = floorsOn(map);
  const [wanted, setFloor] = useState<number | null>(() =>
    map.here ? floorOf(map.here) : (lastFloor(id) ?? null),
  );
  const floor = floors.length < 2 || wanted === null || !floors.includes(wanted) ? null : wanted;
  useEffect(() => keepLastFloor(id, floor), [id, floor]);
  const shown = useMemo(() => mapOn(map, floor), [map, floor]);
  const pins = find?.(map.pins) ?? null;
  const pin = pins?.find((one) => one.id === picked?.id);
  const isHereOn = maps.find(({ here }) => here);

  const placed = ({ x, y }: Spot): Spot =>
    withFloor<Spot>({ x, y }, floor ?? floorAt(inReach(map, { x, y }, null), { x, y }));
  // A game has one marker, so putting it on this map takes it off another. Undo puts it back there.
  const markHere = (spot: Spot) =>
    run(async () => {
      const before = await journal.setHere(id, spot);
      setIsAiming(false);
      offerUndo('Marked where you are', async () => {
        await journal.setHere(before?.id ?? id, before?.at ?? null);
      });
    });
  const goToMe = () => {
    if (!map.here) return isHereOn && onPick(isHereOn.id);
    if (floor !== null) setFloor(floorOf(map.here));
    setView((now) => ({ ...map.here!, zoom: Math.max(2, now?.zoom ?? 2) }));
  };
  return (
    <View style={styles.fill}>
      {!isResting && <FloorRow floors={floors} picked={floor} onPick={setFloor} />}
      <View style={styles.map}>
        <MapView
          map={shown}
          floor={floor}
          pins={pins}
          selected={pin?.id ?? null}
          view={view}
          onView={setView}
          focus={focus}
          aim={isAiming ? 'here' : null}
          zoom={zoom}
          onPin={(next, isLow) => setPicked(next && { id: next.id, isLow })}
          onHold={(at) => setHeld(placed(at))}
          onTap={() => (picked ? setPicked(null) : onEmptyTap())}
          onHere={goToMe}
          onMoveHere={(to) => void markHere(placed(to))}
          onMovePin={({ id: pinId, x, y, floor: from }, to) =>
            void run(async () => {
              await journal.movePin(pinId, { ...to, floor: from });
              offerUndo('Moved the pin', () => journal.movePin(pinId, { x, y, floor: from }));
            })
          }
        />
        {pin && !isAiming && (
          <View pointerEvents="box-none" style={[styles.card, picked?.isLow ? styles.top : styles.bottom]}>
            <PinCard key={pin.id} pin={pin} problem={null} onClose={() => setPicked(null)} />
          </View>
        )}
      </View>
      <Problem text={problem} />
      {isAiming ? (
        <View style={styles.bar}>
          <AppText variant="small" tone="onBackground" style={styles.fill}>
            Move the map under the marker.
          </AppText>
          <Button
            label="Put it here"
            small
            onPress={() => void markHere(placed(view ?? { x: 0.5, y: 0.5 }))}
          />
          <Button label="Cancel" kind="quiet" small onPress={() => setIsAiming(false)} />
        </View>
      ) : (
        !isResting && (
          <View style={styles.bar}>
            <Button
              label="-"
              kind="quiet"
              accessibilityLabel="Zoom out"
              onPress={() => zoom.current?.out()}
            />
            <Button label="+" kind="quiet" accessibilityLabel="Zoom in" onPress={() => zoom.current?.in()} />
            {isHereOn && (
              <View style={styles.fill}>
                <Button label="Go to me" kind="quiet" small onPress={goToMe} />
              </View>
            )}
            <View style={styles.fill}>
              <Button
                label={map.here ? 'Move me' : 'I am here'}
                kind="quiet"
                small
                accessibilityHint="Marks where you are on this map"
                onPress={() => {
                  setPicked(null);
                  if (map.here) goToMe();
                  setIsAiming(true);
                }}
              />
            </View>
          </View>
        )
      )}
      {held && (
        <Menu
          title={map.name}
          onClose={() => setHeld(null)}
          items={[
            { label: 'I am here', onPress: () => void markHere(held) },
            { label: 'Draw, pins and more', onPress: () => openMap(gameId, id) },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  words: { padding: space.md, gap: space.md },
  map: { flex: 1, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
  card: { position: 'absolute', left: space.sm, right: space.sm },
  top: { top: space.sm },
  bottom: { bottom: space.sm },
});
