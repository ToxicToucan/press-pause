/** Switches layers of a map on and off. */

import { View } from 'react-native';

import { layerOf } from '@/domain/maps/drawing';
import { mapLayers, readSheet, type GameMap, type MapLayer, type OffLayer } from '@/domain/maps/map';
import { useJournal } from '@/state/journal-context';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Chip, Chips } from '@/components/ui/chip';
import { useUndo } from '@/components/ui/undo';

/** What of a map shows. Only layers with something in them are named. Nothing is ever deleted here. */
export function LayerChips({ map }: { map: GameMap }) {
  const { maps } = useJournal();
  const offerUndo = useUndo();
  // Only layers that have something on them are listed, and those that are off, or they could never be
  // turned on again.
  const has: Record<MapLayer, boolean> = {
    picture: !readSheet(map.pictureId) && map.pictureId !== '',
    floors: false,
    lines: false,
    stamps: false,
    pins: map.pins.length > 0,
    compass: true,
  };
  for (const shape of map.drawing?.shapes ?? []) has[layerOf(shape)] = true;
  const listed = (Object.keys(mapLayers) as MapLayer[]).filter(
    (id) => has[id] || (id !== 'picture' && map.offLayers.includes(id)),
  );
  const turn = (id: OffLayer) => {
    const isOff = map.offLayers.includes(id);
    const next = isOff ? map.offLayers.filter((other) => other !== id) : [...map.offLayers, id];
    const save = () => maps.setOffLayers(map.id, next);
    save().catch(() => offerUndo("That didn't save", save, 'Try again'));
  };
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small">Show on the map</AppText>
      <Chips>
        {listed.map((id) => (
          <Chip
            key={id}
            role="checkbox"
            label={mapLayers[id]}
            accessibilityLabel={`Show ${mapLayers[id].toLowerCase()}`}
            selected={!map.offLayers.includes(id)}
            onPress={() => turn(id)}
          />
        ))}
        {has.picture && !map.offLayers.includes('picture') && (
          <Chip
            role="checkbox"
            label="Transparent picture"
            selected={map.offLayers.includes('faint')}
            onPress={() => turn('faint')}
          />
        )}
      </Chips>
    </View>
  );
}
