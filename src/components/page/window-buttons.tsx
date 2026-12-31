/** The small buttons on a title bar: minimize, maximize and close. */

import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { buzz } from '@/state/haptics';
import { borderWidth, edges, useTheme } from '@/theme';

/** Pixel drawings on a 7 by 7 grid, sharpest at 14. */
const glyphs = {
  minimize: 'M0 2.5h7v2h-7z',
  open: 'M0 1h1v1h1v1h1v1h1v-1h1v-1h1v-1h1v2h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z',
  maximize: 'M0 0h7v2h-7zM0 2h1v5h-1zM6 2h1v5h-1zM1 6h5v1h-5z',
  restore: 'M2 0h5v5h-1v-4h-3v1h-1zM0 2h5v2h-5zM0 4h1v3h-1zM4 4h1v3h-1zM1 6h3v1h-3z',
  hide: 'M0 0h2v1h1v1h1v-1h1v-1h2v1h-1v1h-1v1h-1v1h1v1h1v1h1v1h-2v-1h-1v-1h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z',
  bringBack: 'M2.5 0h2v2.5h2.5v2h-2.5v2.5h-2v-2.5h-2.5v-2h2.5z',
};

/** Phosphor's own, on an 11 by 11 grid with the brackets. */
const typed = {
  brackets: 'M0 0h3v1h-2v9h2v1h-3zM8 0h3v11h-3v-1h2v-9h-2z',
  minimize: 'M3 5h5v1h-5z',
  open: 'M3 4h1v1h1v1h1v-1h1v-1h1v1h-1v1h-1v1h-1v-1h-1v-1h-1z',
  maximize: 'M3 3h5v1h-5zM3 4h1v4h-1zM7 4h1v4h-1zM4 7h3v1h-3z',
  restore: 'M5 3h3v3h-1v-2h-2zM3 5h3v1h-3zM3 6h1v2h-1zM5 6h1v2h-1zM4 7h1v1h-1z',
  hide: 'M3 3h1v1h-1zM7 3h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM5 5h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM3 7h1v1h-1zM7 7h1v1h-1z',
  bringBack: 'M5 3h1v2h2v1h-2v2h-1v-2h-2v-1h2z',
};

type Glyph = keyof typeof glyphs;

/** What a window shows of its buttons: ink on a fill, both already readable together. */
type Look = { ink: string; fill: string };

const buttonSize = 22;
const touch = 44;
const gap = 6;
/** The X stands apart, so a tap meant for its neighbor doesn't hide the box. */
const hideGap = 14;
/** Keeps a title bar's words clear of the buttons. */
export const windowButtonsRoom = (canHide: boolean) =>
  buttonSize * 2 + gap + (canHide ? buttonSize + hideGap : 0);

/** The X by itself, for things that aren't windows. */
export function CloseMark({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 7 7">
      <Path fill={color} d={glyphs.hide} />
    </Svg>
  );
}

/** The sign on a window button. Each theme draws it in its own way. */
function Drawing({ glyph, ink, fill }: Look & { glyph: Glyph }) {
  const theme = useTheme();
  const { colors, bevel, windowButtons } = theme;
  if (windowButtons === 'typed') {
    return (
      <View style={{ backgroundColor: fill }}>
        <Svg width={buttonSize} height={buttonSize} viewBox="0 0 11 11">
          <Path fill={ink} d={typed.brackets + typed[glyph]} />
        </Svg>
      </View>
    );
  }
  const solid = windowButtons === 'solid';
  const color = bevel ? colors.onSurfaceRaised : solid ? fill : ink;
  return (
    <View
      style={[
        styles.box,
        edges(theme, 'raised', solid ? ink : colors.line),
        { backgroundColor: bevel ? colors.surfaceRaised : solid ? ink : fill },
      ]}>
      <Svg width={14} height={14} viewBox="0 0 7 7">
        <Path fill={color} d={glyphs[glyph]} />
      </Svg>
    </View>
  );
}

type ButtonProps = Look & { glyph: Glyph; label: string; onPress: () => void };

/** Looks small and takes a whole fingertip. */
export function MinimizeButton({
  side,
  ...props
}: ButtonProps & { side?: 'left' | 'middle' | 'right' | 'apart' }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={() => {
        buzz('tick');
        props.onPress();
      }}
      style={({ pressed }) => [
        styles.touch,
        side === 'left' && styles.left,
        side === 'middle' && styles.middle,
        side === 'right' && styles.right,
        side === 'apart' && styles.apart,
        pressed && styles.pressed,
      ]}>
      <Drawing glyph={props.glyph} ink={props.ink} fill={props.fill} />
    </Pressable>
  );
}

type Props = Look & {
  title: string;
  isClosed: boolean;
  isFull: boolean;
  onMinimize: () => void;
  onMaximize?: () => void;
  /** Left out where the box can't be hidden. */
  onHide?: () => void;
  isHidden?: boolean;
  /** What VoiceOver calls that button. */
  hideLabel: string;
  /** Only hiding makes sense while the boxes are shut to be moved. */
  isArranging?: boolean;
};

/** Over the right end of a title bar, reaching a little past it so the bar can stay thin. */
export function WindowButtons({
  title,
  isClosed,
  isFull,
  isHidden,
  hideLabel,
  isArranging,
  onMinimize,
  onMaximize,
  onHide,
  ...look
}: Props) {
  return (
    <View style={styles.row} pointerEvents="box-none">
      {!isArranging && (
        <MinimizeButton
          {...look}
          side={onMaximize ? 'left' : 'right'}
          glyph={isClosed ? 'open' : 'minimize'}
          label={isClosed ? `Open ${title}` : `Minimize ${title}`}
          onPress={onMinimize}
        />
      )}
      {onMaximize && !isArranging && (
        <MinimizeButton
          {...look}
          side={onHide ? 'middle' : 'right'}
          glyph={isFull ? 'restore' : 'maximize'}
          label={isFull ? `Make ${title} smaller` : `Fill the screen with ${title}`}
          onPress={onMaximize}
        />
      )}
      {onHide && (
        <MinimizeButton
          {...look}
          side="apart"
          glyph={isHidden ? 'bringBack' : 'hide'}
          label={hideLabel}
          onPress={onHide}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', top: -5, right: -11, flexDirection: 'row' },
  touch: {
    width: touch,
    height: touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The two sit close together, and the room to miss is on the outside.
  left: { alignItems: 'flex-end', paddingRight: gap / 2 },
  right: { alignItems: 'flex-start', paddingLeft: gap / 2 },
  middle: { width: gap / 2 + buttonSize + hideGap / 2, alignItems: 'flex-start', paddingLeft: gap / 2 },
  apart: { width: hideGap / 2 + buttonSize + 19, alignItems: 'flex-start', paddingLeft: hideGap / 2 },
  box: {
    width: buttonSize,
    height: buttonSize,
    borderWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8, transform: [{ translateX: 2 }, { translateY: 2 }] },
});
