import type { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { borderWidth, edges, shadowOffset, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';
import { BoxContext, HoldContext, useBox } from './box-context';
import { useHeld } from './feel';
import type { MenuItem } from './menu';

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
  const { titleBar, bevel } = useTheme();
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
  const Bar = fold || box ? Pressable : View;
  const Window = box ? Pressable : View;
  return (
    <Animated.View style={[styles.outer, held.style]}>
      {!bevel && <View style={styles.shadow} />}
      <Window
        // What is inside is read on its own. The title bar has the menu for VoiceOver.
        {...(openMenu && { accessible: false, onLongPress: held.hold })}
        style={[styles.window, main && styles.mainBorder]}>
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
            onPress: fold.onToggle,
          })}
          style={[
            styles.titleBar,
            main && [styles.mainBorder, styles.mainTitleBar],
            quietLines && styles.mainTitleBar,
            fold && styles.foldBar,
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
            style={[styles.title, patch, fold && styles.foldTitle]}>
            {label}
          </AppText>
          {note ? (
            <AppText
              variant="small"
              tone={striped ? 'text' : tone}
              numberOfLines={1}
              style={[styles.title, patch]}>
              {note}
            </AppText>
          ) : null}
          {fold && (
            <AppText variant="label" tone={tone} style={patch}>
              {fold.isOpen ? '-' : '+'}
            </AppText>
          )}
        </Bar>
        {!box?.isClosed && (
          <InsideWindow value={true}>
            <BoxContext value={null}>
              <HoldContext value={held.hold}>
                <View style={styles.body}>{children}</View>
              </HoldContext>
            </BoxContext>
          </InsideWindow>
        )}
      </Window>
    </Animated.View>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors, bevel, titleBar } = theme;
  const mainFill = titleBar === 'solid' ? colors.mainStripe : colors.surface;
  return StyleSheet.create({
    outer: bevel ? {} : { paddingRight: shadowOffset, paddingBottom: shadowOffset },
    shadow: {
      position: 'absolute',
      top: shadowOffset,
      left: shadowOffset,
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
      borderBottomWidth: bevel ? 0 : borderWidth,
      borderColor: colors.panelLine,
    },
    mainTitleBar: { backgroundColor: mainFill },
    stripes: { position: 'absolute', top: 1, left: 0, right: 0, gap: 3 },
    stripe: { height: 1, backgroundColor: colors.mainStripe },
    quietStripe: { backgroundColor: colors.textMuted },
    // Tall enough to tap.
    foldBar: { minHeight: 44 },
    foldTitle: { marginRight: 'auto' },
    title: { flexShrink: 1 },
    mainTitle: { paddingHorizontal: titleBar === 'solid' ? 0 : space.sm, backgroundColor: mainFill },
    body: { padding: 12, gap: 10 },
  });
};
