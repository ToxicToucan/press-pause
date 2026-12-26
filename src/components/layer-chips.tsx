import { View } from 'react-native';

import { layerOf } from '@/domain/drawing';
import { mapLayers, readSheet, type GameMap, type MapLayer, type OffLayer } from '@/domain/map';
import { useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Chip, Chips } from './chip';
import { useUndo } from './undo';

/** What of a map shows. Only layers with something in them are named. Nothing is ever deleted here. */
export function LayerChips({ map }: { map: GameMap }) {
  const { maps } = useJournal();
  const offerUndo = useUndo();
  const has: Record<MapLayer, boolean> = {
    picture: !readSheet(map.pictureId) && map.pictureId !== '',
    floors: false,
    lines: false,
    stamps: false,
    pins: map.pins.length > 0,
  };
  for (const shape of map.drawing?.shapes ?? []) has[layerOf(shape)] = true;
  const listed = (Object.keys(mapLayers) as MapLayer[]).filter(
    (id) => has[id] || (id !== 'picture' && map.offLayers.includes(id)),
  );
  if (listed.length === 0) return null;
  const turn = (id: OffLayer) => {
    const isOff = map.offLayers.includes(id);
    const next = isOff ? map.offLayers.filter((other) => other !== id) : [...map.offLayers, id];
    const save = () => maps.setOffLayers(map.id, next);
    save().catch(() => offerUndo("That didn't save", save, 'Try again'));
  };
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small">Layers that show</AppText>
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
            label="Faint picture"
            selected={map.offLayers.includes('faint')}
            onPress={() => turn('faint')}
          />
        )}
      </Chips>
    </View>
  );
}
