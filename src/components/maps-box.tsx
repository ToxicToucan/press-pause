import { Pressable, View } from 'react-native';

import type { PinTarget } from '@/domain/map';
import { pinsOn } from '@/domain/map';
import { useMaps } from '@/state/journal-provider';

import { AppText } from './app-text';
import { Button } from './button';
import { LinkRow } from './link-row';
import { usePinFacts } from './map-pin';
import { MapPeek } from './map-view';
import { Panel } from './panel';
import { PretendArt } from './pretend-map';
import { openMap, writeMap } from './world-links';

const countPins = (count: number) => (count > 0 ? `${count} ${count === 1 ? 'pin' : 'pins'}` : undefined);

/** The maps of a game, with the first one in view. Nothing until there is one. */
export function MapsBox({ gameId }: { gameId: string }) {
  const maps = useMaps(gameId);
  const find = usePinFacts(gameId);
  if (!maps || !find || maps.length === 0) return null;
  const [first, ...others] = maps;
  const pins = find(first.pins);
  return (
    <Panel label="Maps" note={String(maps.length)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[first.name, countPins(pins.length)].filter(Boolean).join(', ')}
        onPress={() => openMap(gameId, first.id)}
        style={({ pressed }) => pressed && { opacity: 0.6 }}>
        {first.pictureId !== '' && <MapPeek map={first} pins={pins} height={200} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8 }}>
          <AppText style={{ flexShrink: 1 }}>{first.name}</AppText>
          <AppText variant="small">{countPins(pins.length)}</AppText>
        </View>
      </Pressable>
      {others.length > 0 && (
        <View>
          {others.map((map) => (
            <LinkRow
              key={map.id}
              label={map.name}
              value={countPins(find(map.pins).length)}
              onPress={() => openMap(gameId, map.id)}
            />
          ))}
        </View>
      )}
      <Button label="+ Map" kind="quiet" onPress={() => writeMap(gameId)} />
    </Panel>
  );
}

/** For a game without a map: one that is clearly made up, and a tap away from a real one. */
export function PretendMap({ gameId }: { gameId: string }) {
  return (
    <Panel label="Map">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a map"
        accessibilityHint="Draw one, find one online, or choose a picture"
        onPress={() => writeMap(gameId)}
        style={({ pressed }) => [{ gap: 8 }, pressed && { opacity: 0.6 }]}>
        <PretendArt />
        <AppText variant="small">Tap to add a map.</AppText>
      </Pressable>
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
