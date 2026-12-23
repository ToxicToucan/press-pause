import type { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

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
import { Snap, useGrowth, useHeld } from './feel';
import type { MenuItem } from './menu';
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
  /** What holding it offers besides moving and hiding, when it is a box on a page. */
  menu?: MenuItem[];
}>;

/** A desktop window with a title bar. */
export function Panel({ label, note, main, lined, menu, children, ...props }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  // Large letters leave room for one of them, and the name matters more. VoiceOver says both.
  const showsNote = !useLargeText() || (note?.length ?? 0) < 4;
  const { titleBar, bevel } = theme;
  const box = useBox();
  // A closed box opens with a tap on its title.
  const fold = props.fold ?? (box?.isClosed ? { isOpen: false, onToggle: box.onOpen } : undefined);
  const openMenu = box ? () => box.openMenu(label, menu ?? []) : undefined;
  const held = useHeld(openMenu);
  const quietLines = !main && lined && titleBar === 'striped';
  const striped = quietLines || (main && titleBar === 'striped');
  const tone = main ? 'mainTitle' : quietLines ? 'text' : 'onHeader';
  // Covers the lines behind the words.
  const patch = (main || quietLines) && styles.mainTitle;
  const isOpen = props.fold?.isOpen ?? !box?.isClosed;
  const isFull = box?.isFull ?? false;
  const growth = useGrowth(isFull);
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
  const Bar = fold || box ? Pressable : View;
  const Window = box ? Pressable : View;
  return (
    <Animated.View
      style={[styles.outer, isFull && styles.full, { transform: [...held.style.transform, growth] }]}>
      {!bevel && <View style={styles.shadow} />}
      <Window
        // What is inside is read on its own. The title bar has the menu for VoiceOver.
        {...(openMenu && { accessible: false, onLongPress: held.hold })}
        style={[styles.window, main && styles.mainBorder, isFull && styles.full]}>
        <Bar
          {...(openMenu && {
            accessibilityRole: 'header',
            accessibilityLabel: note ? `${label}, ${note}` : label,
            accessibilityHint: 'Hold for settings',
            accessibilityActions: [{ name: 'settings', label: 'Settings of this box' }],
            onAccessibilityAction: openMenu,
            onLongPress: held.hold,
          })}
          {...(fold && {
            accessibilityRole: 'button',
            accessibilityState: { expanded: fold.isOpen },
            'aria-expanded': fold.isOpen,
            accessibilityLabel: note ? `${label}, ${note}` : label,
            onPress: () => {
              if (box) buzz('tick');
              fold.onToggle();
            },
          })}
          style={[
            styles.titleBar,
            main && [styles.mainBorder, styles.mainTitleBar],
            quietLines && styles.mainTitleBar,
            box && styles.boxBar,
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
            accessibilityRole={openMenu ? 'text' : 'header'}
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
            isClosed={!isOpen}
            isFull={isFull}
            onMinimize={minimize}
            onMaximize={maximize}
          />
        )}
        <Snap open={!box?.isClosed}>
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
    boxBar: { minHeight: 34, paddingRight: windowButtonsRoom + 16 },
    boxTitle: { marginRight: 'auto' },
    title: { flexShrink: 1 },
    mainTitle: { paddingHorizontal: titleBar === 'solid' ? 0 : space.sm, backgroundColor: mainFill },
    body: { padding: 12, gap: 10 },
  });
};
