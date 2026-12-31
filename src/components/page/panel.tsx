/** A plain window with a title bar. */

import { use, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type ViewInstance,
} from 'react-native';

import { buzz } from '@/state/haptics';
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
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { holdMs, Collapsible, useGrowThenHold } from '@/components/touch/motion';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { SlidingText } from '@/components/ui/sliding-text';

import { BoxContext, HoldContext, useBox } from './box-context';
import { ContentContext, PageEnd, useContent, usePageEnd } from './page-end';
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
  /** How many things are listed in it. A long list may take the room that is left on its page. */
  list?: number;
  /**
   * True for a tab of a game, which does that with any number of things in it, and false for what never
   * should. A window with a large text box does it by itself.
   */
  fills?: boolean;
}>;

/** A shorter list would be lost in a tall box, which Mitch finds strange. */
const longList = 4;

/** As short as two taps allow, so one tap doesn't feel slow. */
const doubleTapMs = 220;

/** A desktop window with a title bar. */
export function Panel({ label, note, main, lined, menu, list = 0, fills, children, ...props }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  // Large letters leave room for one of them, and the name matters more. VoiceOver says both.
  const showsNote = !useLargeText() || (note?.length ?? 0) < 4;
  const { titleBar, bevel } = theme;
  const box = useBox();
  const fold = props.fold ?? (box?.isClosed ? { isOpen: false, onToggle: box.onOpen } : undefined);
  const isArranging = box?.isArranging ?? false;
  const [menuIsOpen, setMenuIsOpen] = useState(false);
  const openMenu = () => setMenuIsOpen(true);
  const grown = useGrowThenHold(openMenu);
  const lift = box?.lift;
  const hold = lift
    ? () => {
        buzz('hold');
        lift(openMenu);
      }
    : box
      ? grown.hold
      : undefined;
  // Dragging needs eyes, so VoiceOver has every move as an action.
  const own = (menu ?? []).map((item) => ({
    label: item.label,
    onPress: () => {
      if (item.inside && box?.isClosed) box.onOpen();
      item.onPress();
    },
  }));
  const words = !box?.hasMore
    ? ['Hide', `Hide ${label}`]
    : box.isHidden
      ? ['Keep on the page', `Keep ${label} on the page`]
      : ['Put in More', `Put ${label} in More`];
  const hide = box?.onHide ? [{ label: words[0], onPress: () => box.onHide?.(label) }] : [];
  const actions = box ? [...own, ...box.moves, ...hide] : [];
  const quietLines = !main && lined && titleBar === 'striped';
  const striped = quietLines || (main && titleBar === 'striped');
  const tone = main ? 'mainTitle' : quietLines ? 'text' : 'onHeader';
  // Covers the lines behind the words.
  const patch = (main || quietLines) && styles.mainTitle;
  const isOpen = props.fold?.isOpen ?? !box?.isClosed;
  const isFull = box?.isFull ?? false;
  const place = useRef<ViewInstance>(null);
  const outerTell = use(ContentContext);
  const { isEnd, tell: ownTell } = usePageEnd(place, Boolean(box) || fills === false);
  const tell = box ? outerTell : ownTell;
  useContent(fills || list >= longList ? 'list' : null, tell);
  const grows = isFull || (box ? box.fills && fills !== false && isOpen : isEnd);
  // A box grows and shrinks from the outside, so the window only follows.
  const follows = grows || (box !== null && fills !== false);
  const reaches = follows && styles.full;
  const minimize = () => {
    // Out of full size first, so what is minimized is seen among the others.
    if (isFull) box?.onFull?.(false);
    // Back to its line in More, which has nothing to shut.
    if (isFull && box?.isHidden) return;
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
  const held = [
    ...own,
    ...(maximize ? [{ label: isFull ? 'Make smaller' : 'Full page', onPress: maximize }] : []),
    ...hide,
    ...(box?.arrange ? [{ label: 'Move boxes', onPress: box.arrange }] : []),
  ];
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
  const body = (
    <InsideWindow value={true}>
      <BoxContext value={null}>
        <HoldContext value={hold}>
          <View style={[styles.body, grows && styles.full]}>
            <ContentContext value={tell}>
              <PageEnd off>{children}</PageEnd>
            </ContentContext>
          </View>
        </HoldContext>
      </BoxContext>
    </InsideWindow>
  );
  const panel = (
    <Animated.View
      ref={place}
      collapsable={false}
      testID={grows ? 'page-end' : undefined}
      style={[styles.outer, reaches, !lift && grown.style]}>
      {!bevel && <View style={styles.shadow} />}
      <Window
        // What is inside is read on its own. The title bar has the actions for VoiceOver.
        {...(box && { accessible: false, onLongPress: hold, delayLongPress: holdMs })}
        style={[styles.window, main && styles.mainBorder, reaches]}>
        <View {...(box && slide.handlers)}>
          <Bar
            {...(box && {
              accessibilityRole: 'header',
              accessibilityLabel: note ? `${label}, ${note}` : label,
              accessibilityHint: 'Hold for the menu',
              accessibilityActions: actions.map((action) => ({ name: action.label, label: action.label })),
              onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) =>
                actions.find((action) => action.label === nativeEvent.actionName)?.onPress(),
              onLongPress: hold,
              // A swipe still scrolls, and a short hold is enough once they wobble.
              delayLongPress: isArranging ? 120 : holdMs,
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
            <SlidingText
              variant="label"
              // The whole bar is the heading when it can be held.
              accessibilityRole={box ? 'text' : 'header'}
              tone={tone}
              style={[styles.title, patch, box && styles.boxTitle, Boolean(note) && styles.first]}>
              {label}
            </SlidingText>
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
              hideLabel={words[1]}
              onHide={box.onHide && (() => box.onHide?.(label))}
            />
          )}
        </View>
        {box ? (
          <Collapsible open={!box.isClosed && !isArranging} keeps={box.isHeld} fills={grows}>
            {body}
          </Collapsible>
        ) : (
          body
        )}
      </Window>
    </Animated.View>
  );
  if (!box) return panel;
  return (
    <SlideOver box={box} label={label} items={menu ?? []} x={slide.x} fills={follows}>
      {panel}
      {menuIsOpen && <Menu title={label} items={held} onClose={() => setMenuIsOpen(false)} />}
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
    // Not wider in a row, only as high as there is room. It can get lower than what is in it.
    full: { flexGrow: 1, flexShrink: 1 },
    boxBar: { minHeight: 34 },
    boxTitle: { marginRight: 'auto' },
    title: { flexShrink: 1 },
    // The name matters more than the date beside it.
    first: { flexShrink: 0, maxWidth: '75%' },
    mainTitle: { paddingHorizontal: titleBar === 'solid' ? 0 : space.sm, backgroundColor: mainFill },
    body: { padding: 12, gap: 10 },
  });
};
