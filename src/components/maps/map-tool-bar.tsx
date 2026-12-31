/** The tools for drawing on a map and for the fog, as buttons. */

import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/page/form-screen';
import type { DrawTool, Shape } from '@/domain/maps/drawing';
import { stampIcons, stamps, type StampIcon } from '@/domain/maps/stamps';
import { buzz } from '@/state/haptics';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import type { FogTool } from './map-tools';
import { stampPaths } from './stamp-icons';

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
export function Tools<Kind extends string>({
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
export function useToolSave<T extends unknown[]>(save: (...change: T) => Promise<unknown>) {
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
export function StampPicker({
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

export const drawTools: Record<DrawTool, string> = {
  rooms: 'Rooms',
  pen: 'Pen',
  stamps: 'Stamps',
  erase: 'Erase',
};
/** Where each tool's work goes, so nobody has to pick a layer first. */
export const layerFor = { rooms: 'floors', pen: 'lines', stamps: 'stamps' } as const;
export const drawAbout: Record<DrawTool, string> = {
  rooms: 'Draw around a space for a room, or a line for a hallway. It snaps to the squares.',
  pen: 'Draw anything. It stays the way you drew it.',
  stamps: 'Tap the map to put one.',
  erase: 'Rub over what you want gone.',
};
export const stampAbout: Partial<Record<StampIcon, string>> = {
  door: 'Tap to put one. Tap it again for open, locked or can’t get in.',
  stairs: 'Tap to put them. Once you’re done, tap them to choose where they lead.',
  arrow: 'For a drop or a door that only goes one way. Tap it again to turn it.',
};
const shapeNames: Record<Exclude<Shape['kind'], 'stamp'>, string> = {
  label: 'text',
  pen: 'line',
  room: 'room',
  area: 'room',
  path: 'hallway',
};
export const fogTools: Record<FogTool, string> = { open: 'Rub away', covered: 'Cover again' };
export const fogAbout = 'Fog covers the map and its pins. Rub it away where you’ve been.';

export const nameOf = (shape: Shape) =>
  shape.kind === 'stamp' ? stamps[shape.icon].toLowerCase() : shapeNames[shape.kind];

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    fill: { flex: 1 },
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
  });
