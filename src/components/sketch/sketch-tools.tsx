/** The tools under the sheet: what the pen is, its ink and how wide it is. */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { inkIds, inks as inkNames, widthIds, widthNames, widths, type Pen } from '@/domain/sketch/sketch';
import { buzz } from '@/state/haptics';
import { borderWidth, keyDepth, keyDown, keyUp, space, useStyles, useTheme, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { Problem } from '@/components/page/form-screen';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';

import { useInks } from './ink';
import type { SketchTool } from './use-tip';

const tools: Record<SketchTool, string> = { pen: 'Pen', line: 'Line', marker: 'Marker', erase: 'Erase' };

type Props = {
  tool: SketchTool;
  onTool: (tool: SketchTool) => void;
  pen: Pen;
  onPen: (pen: Pen) => void;
  /** Null while there is nothing to erase. */
  onEraseAll: (() => void) | null;
  onOptions: () => void;
  problem: string | null;
};

/** The tools under the sheet: pens and eraser, colors and widths. */
export function SketchTools({ tool, onTool, pen, onPen, onEraseAll, onOptions, problem }: Props) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const inks = useInks();
  const { colors } = useTheme();
  return (
    <View style={[styles.tools, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <Problem text={problem} />
      <View style={styles.rows}>
        <View style={[styles.row, styles.half]}>
          <View accessibilityRole="radiogroup" accessibilityLabel="Tool" style={[styles.row, styles.fill]}>
            {(Object.keys(tools) as SketchTool[]).map((id) => (
              <View key={id} style={styles.tool}>
                <Button
                  label={tools[id]}
                  kind={id === tool ? 'primary' : 'quiet'}
                  small
                  accessibilityRole="radio"
                  accessibilityState={{ checked: id === tool }}
                  aria-checked={id === tool}
                  onPress={() => {
                    buzz('pick');
                    onTool(id);
                  }}
                />
              </View>
            ))}
          </View>
          <IconButton icon="dots" label="Drawing options" hint="Paper, and deleting it" onPress={onOptions} />
        </View>
        {tool === 'erase' ? (
          <View style={[styles.row, styles.half]}>
            <AppText variant="small" style={styles.fill}>
              Rub over what should go.
            </AppText>
            <Button
              label="Erase all"
              kind="quiet"
              small
              disabled={!onEraseAll}
              onPress={() => onEraseAll?.()}
            />
          </View>
        ) : (
          <View style={[styles.row, styles.half]}>
            <View accessibilityRole="radiogroup" accessibilityLabel="Ink" style={[styles.row, styles.inks]}>
              {inkIds.map((id) => (
                <Look
                  key={id}
                  label={inkNames[id]}
                  picked={id === pen.ink}
                  onPress={() => onPen({ ...pen, ink: id })}>
                  <View style={[styles.ink, { backgroundColor: inks[id] }]} />
                </Look>
              ))}
            </View>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Width"
              style={[styles.row, styles.widths]}>
              {widthIds.map((id) => (
                <Look
                  key={id}
                  label={widthNames[id]}
                  picked={id === pen.width}
                  onPress={() => onPen({ ...pen, width: id })}>
                  <View style={{ width: 20, height: widths[id], backgroundColor: colors.onSurfaceRaised }} />
                </Look>
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

type LookProps = { label: string; picked: boolean; onPress: () => void; children: ReactNode };

/** One ink or one width, as it looks. */
function Look({ label, picked, onPress, children }: LookProps) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: picked }}
      aria-checked={picked}
      onPress={() => {
        buzz('pick');
        onPress();
      }}
      style={({ pressed }) => [styles.look, picked && styles.picked, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    tools: {
      paddingHorizontal: space.md,
      paddingTop: space.md,
      gap: space.sm,
      borderTopWidth: borderWidth,
      borderColor: theme.colors.mainLine,
      backgroundColor: theme.colors.background,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    fill: { flex: 1 },
    // As wide as its word needs, or Marker breaks in two on the outer screen of an iPhone Duo.
    tool: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
    // Beside each other where there is room for both, which leaves more of the sheet.
    rows: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm },
    // As tall for the eraser, so the sheet keeps its size.
    half: { flexGrow: 1, flexShrink: 1, flexBasis: 330, minHeight: 48 },
    // Every one has its share of the row, because all eight have to fit on a small phone.
    inks: { flex: 5, gap: space.xs },
    widths: { flex: 3, gap: space.xs },
    look: {
      flex: 1,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      ...keyUp(theme, keyDepth),
      backgroundColor: theme.colors.surfaceRaised,
    },
    picked: { ...keyDown(theme, keyDepth), borderColor: theme.colors.accent, borderWidth: borderWidth + 2 },
    pressed: { opacity: 0.8, ...keyDown(theme, keyDepth) },
    ink: { width: 20, height: 20, borderWidth: 1, borderColor: theme.colors.line },
  });
