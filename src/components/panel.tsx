import { useEffect, useRef, type PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';

import { buzz } from '@/state/feel';
import {
  borderWidth,
  edges,
  heavyBorder,
  heavyShadow,
  shadowOffset,
  space,
  useStyles,
  useTheme,
  type Theme,
} from '@/theme';
import { useLargeText } from '@/theme/layout';

import { AppText, InsideWindow } from './app-text';
import { BoxContext, HoldContext, useBox } from './box-context';
import { Snap, useHeld } from './feel';
import type { MenuItem } from './menu';
import { SlideOver, useSlide } from './slide-over';
import { WindowButtons, windowButtonsRoom } from './window-buttons';

type Props = PropsWithChildren<{
  label: string;
  /** A short count or date on the right. */
  note?: string;
  /** One per screen at most: the window that matters most. */
  main?: boolean;
  /** Gives an ordinary window title bar lines too, in themes that have them. */
  lined?: boolean;
  /** Makes the title bar open and close it. What to show while closed is up to the caller. */
  fold?: { isOpen: boolean; onToggle: () => void };
  /**
   * What can be done with it, when it is a box on a page. Pulling the title bar to the left shows
   * these, and VoiceOver has them as actions. Each needs another way that is easier to find.
   */
  menu?: MenuItem[];
}>;

/** As short as two taps allow, so one tap doesn't feel slow. */
const doubleTapMs = 220;

/** A desktop window with a title bar. */
export function Panel({ label, note, main, lined, menu, children, ...props }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  // Large letters leave room for one of them, and the name matters more. VoiceOver says both.
  const showsNote = !useLargeText() || (note?.length ?? 0) < 4;
  const { titleBar, bevel } = theme;
  const box = useBox();
  const fold = props.fold ?? (box?.isClosed ? { isOpen: false, onToggle: box.onOpen } : undefined);
  const isArranging = box?.isArranging ?? false;
  const arrange = box?.arrange;
  const held = useHeld(arrange ? () => arrange(false) : box?.onHold);
  const lift = useHeld(arrange ? () => arrange(true) : box?.onHold);
  // Dragging needs eyes, so VoiceOver has every move as an action.
  const actions = box
    ? [
        ...(menu ?? []).map((item) => ({
          label: item.label,
          onPress: () => {
            if (item.inside && box.isClosed) box.onOpen();
            item.onPress();
          },
        })),
        ...box.moves,
        ...(box.onHide
          ? [{ label: box.isHidden ? 'Stop hiding' : 'Hide', onPress: () => box.onHide?.(label) }]
          : []),
      ]
    : [];
  const quietLines = !main && lined && titleBar === 'striped';
  const striped = quietLines || (main && titleBar === 'striped');
  const tone = main ? 'mainTitle' : quietLines ? 'text' : 'onHeader';
  // Covers the lines behind the words.
  const patch = (main || quietLines) && styles.mainTitle;
  const isOpen = props.fold?.isOpen ?? !box?.isClosed;
  const isFull = box?.isFull ?? false;
  const minimize = () => {
    // Out of full size first, so what is minimized is seen among the others.
    if (isFull) box?.onFull?.(false);
    if (props.fold) props.fold.onToggle();
    else if (box?.isClosed) box.onOpen();
    else box?.onClose();
  };
  const maximize =
    box?.onFull &&
    (() => {
      // A page with only the summary on it would be mostly empty.
      if (!isFull && props.fold && !props.fold.isOpen) props.fold.onToggle();
      box.onFull?.(!isFull);
    });
  const lastTap = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(lastTap.current), []);
  /** One tap on the title bar shuts or opens the window, two fill the page with it. */
  const tapBar = () => {
    if (isArranging) return;
    if (!box) return fold?.onToggle();
    if (box.slide) return box.setSlide(null);
    // Felt at once, because what it does waits for a second tap.
    buzz('tick');
    if (lastTap.current !== undefined) {
      clearTimeout(lastTap.current);
      lastTap.current = undefined;
      return maximize?.();
    }
    lastTap.current = setTimeout(() => {
      lastTap.current = undefined;
      if (isFull) box.onFull?.(false);
      else if (fold) fold.onToggle();
      else box.onClose();
    }, doubleTapMs);
  };
  const slide = useSlide(box);
  const Bar = fold || box ? Pressable : View;
  const Window = box ? Pressable : View;
  const panel = (
    <Animated.View
      style={[
        styles.outer,
        isFull && styles.full,
        { transform: [...held.style.transform, ...lift.style.transform] },
      ]}>
      {!bevel && <View style={styles.shadow} />}
      <Window
        // What is inside is read on its own. The title bar has the actions for VoiceOver.
        {...(box && { accessible: false, onLongPress: isArranging ? undefined : held.hold })}
        style={[styles.window, main && styles.mainBorder, isFull && styles.full]}>
        <View {...(box && slide.handlers)}>
          <Bar
            {...(box && {
              accessibilityRole: 'header',
              accessibilityLabel: note ? `${label}, ${note}` : label,
              accessibilityHint: `Hold ${arrange ? 'to arrange the boxes' : 'for the menu'}. Swipe left for options`,
              accessibilityActions: actions.map((action) => ({ name: action.label, label: action.label })),
              onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) =>
                actions.find((action) => action.label === nativeEvent.actionName)?.onPress(),
              onLongPress: lift.hold,
              // A swipe still scrolls, and a short hold is enough once they wobble.
              delayLongPress: isArranging ? 120 : 500,
            })}
            {...(fold && {
              accessibilityRole: 'button',
              accessibilityState: { expanded: fold.isOpen },
              'aria-expanded': fold.isOpen,
              accessibilityLabel: note ? `${label}, ${note}` : label,
            })}
            {...((fold || box) && { onPress: tapBar })}
            style={[
              styles.titleBar,
              main && [styles.mainBorder, styles.mainTitleBar],
              quietLines && styles.mainTitleBar,
              box && [styles.boxBar, { paddingRight: windowButtonsRoom(!!box.onHide) + 16 }],
            ]}>
            {striped && (
              // More stripes than fit, so large text still gets a full bar.
              <View style={styles.stripes}>
                {Array.from({ length: 24 }, (_, index) => (
                  <View key={index} style={[styles.stripe, quietLines && styles.quietStripe]} />
                ))}
              </View>
            )}
            <AppText
              variant="label"
              // The whole bar is the heading when it can be held.
              accessibilityRole={box ? 'text' : 'header'}
              tone={tone}
              numberOfLines={1}
              style={[styles.title, patch, box && styles.boxTitle]}>
              {label}
            </AppText>
            {note && showsNote ? (
              <AppText
                variant="small"
                tone={striped ? 'text' : tone}
                numberOfLines={1}
                style={[styles.title, patch]}>
                {note}
              </AppText>
            ) : null}
          </Bar>
          {box && (
            <WindowButtons
              title={label}
              ink={theme.colors[tone]}
              fill={
                main || quietLines
                  ? main && titleBar === 'solid'
                    ? theme.colors.mainStripe
                    : theme.colors.surface
                  : theme.colors.header
              }
              isArranging={isArranging}
              isClosed={!isOpen}
              isFull={isFull}
              onMinimize={minimize}
              onMaximize={maximize}
              isHidden={box.isHidden}
              onHide={box.onHide && (() => box.onHide?.(label))}
            />
          )}
        </View>
        <Snap open={!box?.isClosed && !isArranging}>
          <InsideWindow value={true}>
            <BoxContext value={null}>
              <HoldContext value={held.hold}>
                <View style={styles.body}>{children}</View>
              </HoldContext>
            </BoxContext>
          </InsideWindow>
        </Snap>
      </Window>
    </Animated.View>
  );
  if (!box) return panel;
  return (
    <SlideOver box={box} label={label} items={menu ?? []} x={slide.x}>
      {panel}
    </SlideOver>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors, bevel, titleBar, heavy } = theme;
  const drop = heavy ? heavyShadow : shadowOffset;
  const mainFill = titleBar === 'solid' ? colors.mainStripe : colors.surface;
  return StyleSheet.create({
    outer: bevel ? {} : { paddingRight: drop, paddingBottom: drop },
    shadow: {
      position: 'absolute',
      top: drop,
      left: drop,
      right: 0,
      bottom: 0,
      backgroundColor: colors.shadow,
    },
    window: { borderWidth, ...edges(theme, 'raised', colors.panelLine), backgroundColor: colors.surface },
    mainBorder: bevel ? {} : { borderColor: colors.mainLine },
    titleBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
      paddingHorizontal: 10,
      paddingVertical: space.xs,
      overflow: 'hidden',
      backgroundColor: colors.header,
      borderBottomWidth: bevel ? 0 : heavy ? heavyBorder : borderWidth,
      borderColor: colors.panelLine,
    },
    mainTitleBar: { backgroundColor: mainFill },
    stripes: { position: 'absolute', top: 1, left: 0, right: 0, gap: 3 },
    stripe: { height: 1, backgroundColor: colors.mainStripe },
    quietStripe: { backgroundColor: colors.textMuted },
    full: { flexGrow: 1 },
    boxBar: { minHeight: 34 },
    boxTitle: { marginRight: 'auto' },
    title: { flexShrink: 1 },
    mainTitle: { paddingHorizontal: titleBar === 'solid' ? 0 : space.sm, backgroundColor: mainFill },
    body: { padding: 12, gap: 10 },
  });
};
