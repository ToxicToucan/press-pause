/** One tab, as both the main tabs and those of a game draw it. */

import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { borderWidth, keyDown, keyUp, smallKeyDepth, space, useStyles, useTheme, type Theme } from '@/theme';

import { isMotionReduced } from '@/state/haptics';

import { SlidingText } from '@/components/ui/sliding-text';
import { tabIcons, type TabIcon } from './tab-icons';

/** The side of a tab that has the line. The open tab is the gap in it. */
type Edge = 'top' | 'bottom' | 'left' | 'right';

/** Between one tab and the next. The line runs on through it. */
export const tabGap = 4;

/** From here on a name is a little too wide for the strip beside the clock. */
const longLabel = 12;

/** The line that the page and its tabs share. */
export function useTabLine(edge: Edge) {
  const styles = useStyles(makeStyles);
  return styles[edge];
}

/** Light themes always fill the open tab. The page's own color is too close to the other tabs there. */
const isFilled = ({ dark, openTab }: Theme) => !dark || openTab === 'filled';

type TabBoxProps = Pick<
  PressableProps,
  | 'onPress'
  | 'disabled'
  | 'onLongPress'
  | 'delayLongPress'
  | 'accessibilityLabel'
  | 'accessibilityHint'
  | 'accessibilityActions'
  | 'onAccessibilityAction'
> & {
  icon: TabIcon | ((color: string) => ReactNode);
  label: string;
  selected: boolean;
  edge: Edge;
  /** In the strip beside the clock, which has no room for larger text. */
  fixed?: boolean;
  /** Under the finger that moves it, so it covers what is below. */
  isLifted?: boolean;
  /** Holding it does something too, and this fills up meanwhile. */
  holdMs?: number;
  /** Does something instead of being a page. `selected` then says that what it opens is there. */
  isButton?: boolean;
};

/** A tab with its icon over its name: a page of the app or a part of a game. */
export function TabBox({
  icon,
  label,
  selected,
  edge,
  fixed,
  isLifted,
  isButton,
  holdMs,
  ...props
}: TabBoxProps) {
  const [isDown, setIsDown] = useState(false);
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const { colors, bevel, openTab } = theme;
  // The colors depend on how the theme draws an open tab: filled, or only marked at the edge.
  const filled = isFilled(theme);
  const closed = bevel ? 'onSurfaceRaised' : openTab === 'filled' ? 'onTabBar' : 'onBackgroundMuted';
  const tone = selected ? (filled ? 'onAccent' : 'mainTitle') : closed;
  return (
    <Pressable
      {...props}
      {...(holdMs !== undefined && {
        delayLongPress: holdMs,
        onPressIn: () => setIsDown(true),
        onPressOut: () => setIsDown(false),
      })}
      accessibilityRole={isButton ? 'button' : 'tab'}
      accessibilityState={isButton ? { disabled: Boolean(props.disabled) } : { selected }}
      aria-selected={isButton ? undefined : selected}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      style={({ pressed }) => [
        styles.tab,
        fixed && styles.fixed,
        selected && [styles.open, filled && styles.filled, styles[`${edge}Open`]],
        pressed && !isLifted && styles.pressed,
        props.disabled && styles.off,
      ]}>
      {selected && (
        // A bar and a pointer, so that color isn't the only sign.
        <View style={[styles.bar, styles[`${edge}Bar`]]} />
      )}
      <View>
        {selected && (
          <Svg width={8} height={14} viewBox="0 0 4 7" style={styles.pointer}>
            <Path fill={filled ? colors.onAccent : colors.accent} d="M0 0h1v1h1v1h1v1h1v1H3v1H2v1H1v1H0z" />
          </Svg>
        )}
        {typeof icon === 'string' ? <TabGlyph name={icon} color={colors[tone]} /> : icon(colors[tone])}
      </View>
      <Label text={label} tone={tone} fixed={fixed} touched={selected} holds={isLifted} />
      {holdMs !== undefined && isDown && !isMotionReduced() && <Fills ms={holdMs} />}
    </Pressable>
  );
}

/** A tap is over before it shows. */
const fillsAfterMs = 140;

/** Says that holding on does something. */
function Fills({ ms }: { ms: number }) {
  const { colors } = useTheme();
  const [part] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const fills = Animated.timing(part, {
      toValue: 1,
      delay: fillsAfterMs,
      duration: ms - fillsAfterMs,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    fills.start();
    return () => fills.stop();
  }, [part, ms]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        ...StyleSheet.absoluteFill,
        opacity: 0.35,
        backgroundColor: colors.onAccent,
        transformOrigin: 'left',
        transform: [{ scaleX: part }],
      }}
    />
  );
}

type ActionBoxProps = Pick<PressableProps, 'onPress' | 'onLongPress' | 'accessibilityLabel'> & {
  icon: TabIcon | ((color: string) => ReactNode);
  label: string;
  /** For one that changes the tabs themselves. */
  dashed?: boolean;
  fixed?: boolean;
};

/** A button that sits among the tabs. Filled like the app's other buttons, or dashed, so it doesn't pass for one. */
export function ActionBox({ icon, label, dashed, fixed, ...props }: ActionBoxProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const tone = dashed ? 'onBackground' : 'onSurfaceRaised';
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      style={({ pressed }) => [
        styles.tab,
        fixed && styles.fixed,
        dashed ? styles.dashed : styles.action,
        pressed && [styles.pressed, !dashed && styles.actionPressed],
      ]}>
      {typeof icon === 'string' ? <TabGlyph name={icon} color={colors[tone]} /> : icon(colors[tone])}
      <Label text={label} tone={tone} fixed={fixed} />
    </Pressable>
  );
}

export const TabGlyph = ({ name, color }: { name: TabIcon; color: string }) => (
  <Svg width={22} height={20} viewBox="0 0 11 10">
    <Path fill={color} d={tabIcons[name]} />
  </Svg>
);

type LabelProps = {
  text: string;
  tone: keyof Theme['colors'];
  fixed?: boolean;
  touched?: boolean;
  holds?: boolean;
};

/** The name of a tab. A long one slides by when the tab is touched. */
function Label({ text, tone, fixed, touched, holds }: LabelProps) {
  const styles = useStyles(makeStyles);
  return (
    <SlidingText
      variant="control"
      tone={tone}
      touched={touched}
      holds={holds}
      // The strip has no room to grow. Holding a tab there shows its name large.
      maxFontSizeMultiplier={fixed ? 1 : 1.4}
      style={styles.labelBox}
      textStyle={[styles.label, fixed && text.length >= longLabel && styles.longLabel]}>
      {text}
    </SlidingText>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors, bevel, openTab, heavy } = theme;
  const edge = heavy ? colors.line : colors.accent;
  return StyleSheet.create({
    top: { borderTopWidth: borderWidth, borderColor: edge },
    bottom: { borderBottomWidth: borderWidth, borderColor: edge },
    left: { borderLeftWidth: borderWidth, borderColor: edge },
    right: { borderRightWidth: borderWidth, borderColor: edge },
    tab: {
      minHeight: 48,
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: space.sm,
      paddingVertical: space.xs,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: bevel
        ? colors.surfaceRaised
        : openTab === 'filled'
          ? colors.tabBar
          : colors.background,
    },
    fixed: { height: 44, minHeight: 44, paddingHorizontal: 0, paddingVertical: 0 },
    open: { borderColor: edge },
    filled: { backgroundColor: colors.accent },
    // Down a side it runs off the screen too.
    leftOpen: { borderLeftWidth: 0, borderRightWidth: 0 },
    rightOpen: { borderLeftWidth: 0, borderRightWidth: 0 },
    topOpen: { borderTopWidth: 0 },
    bottomOpen: { borderBottomWidth: 0 },
    bar: { position: 'absolute', backgroundColor: edge },
    leftBar: { top: 0, bottom: 0, left: 0, width: 4 },
    rightBar: { top: 0, bottom: 0, right: 0, width: 4 },
    topBar: { bottom: 0, left: 0, right: 0, height: 3 },
    bottomBar: { top: 0, left: 0, right: 0, height: 3 },
    pointer: { position: 'absolute', left: -14, top: 3 },
    dashed: { backgroundColor: 'transparent', borderStyle: 'dashed' },
    action: {
      height: 48,
      backgroundColor: colors.surfaceRaised,
      ...keyUp(theme, smallKeyDepth),
    },
    actionPressed: keyDown(theme, smallKeyDepth),
    pressed: { opacity: 0.8, transform: [{ translateX: 1 }, { translateY: 1 }] },
    off: { opacity: 0.4 },
    label: { fontSize: 11, lineHeight: 13 },
    labelBox: { maxWidth: '100%' },
    longLabel: { fontSize: 10 },
  });
};
