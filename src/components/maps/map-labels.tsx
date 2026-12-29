/** The words on a map, always upright. */

import { StyleSheet, View } from 'react-native';

import { isExplored } from '@/domain/maps/fog';
import { pointOf, type GameMap, type MapLayout } from '@/domain/maps/map';
import { spotOf } from '@/domain/maps/stamps';
import { useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';

type Props = {
  map: Pick<GameMap, 'drawing' | 'fog' | 'offLayers'>;
  layout: MapLayout;
  /** What is drawn then lies over the fog, and so do its words. */
  isDrawing?: boolean;
};

/** The words on a map. As pins do, they keep one size, so they can be read however far away the map is. */
export function MapLabels({ map: { drawing, fog, offLayers }, layout, isDrawing = false }: Props) {
  const styles = useStyles(makeStyles);
  if (!drawing || offLayers.includes('stamps')) return null;
  return drawing.shapes.map((shape, index) => {
    if (shape.kind !== 'label') return null;
    const spot = spotOf(shape, drawing);
    if (!isDrawing && !isExplored(fog, spot)) return null;
    const { x, y } = pointOf(layout, spot);
    return (
      <View key={index} pointerEvents="none" style={[styles.place, { left: x - half, top: y - half }]}>
        <AppText variant="small" numberOfLines={2} style={styles.words}>
          {shape.text}
        </AppText>
      </View>
    );
  });
}

const half = 80;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    place: {
      position: 'absolute',
      width: half * 2,
      height: half * 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    words: {
      paddingHorizontal: 4,
      textAlign: 'center',
      color: colors.text,
      backgroundColor: colors.surface,
    },
  });
