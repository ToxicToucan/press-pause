import { useState, type PropsWithChildren, type ReactNode, type Ref } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from 'react-native';

import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, maxReadingWidth, useScreenInsets } from '@/theme/layout';

import { useCovered } from './undo';

/**
 * `wide` lets the content use the whole screen on an open iPhone Duo or iPad.
 * `banner` runs from edge to edge above it, behind the clock.
 * `backdrop` stays put behind the page. `under` starts below the banner and scrolls with it.
 */
export function Screen({
  children,
  wide,
  banner,
  backdrop,
  under,
  onScroll,
  top,
  tabs,
  scroller,
  locked,
  ...kept
}: PropsWithChildren<{
  wide?: boolean;
  banner?: ReactNode;
  backdrop?: ReactNode;
  under?: ReactNode;
  onScroll?: ScrollViewProps['onScroll'];
  /** What comes before the tabs. */
  top?: ReactNode;
  /** A row that stays below the clock once the page scrolls past it. */
  tabs?: (pinned: boolean) => ReactNode;
  scroller?: Ref<ScrollViewInstance>;
  /** Keeps the page still while something on it is dragged. */
  locked?: boolean;
  /** From useKeptPlace. */
  onContentSizeChange?: ScrollViewProps['onContentSizeChange'];
  onScrollBeginDrag?: ScrollViewProps['onScrollBeginDrag'];
}>) {
  const insets = useScreenInsets();
  const covered = useCovered();
  const styles = useStyles(makeStyles);
  const [bodyTop, setBodyTop] = useState(0);
  const [tabsTop, setTabsTop] = useState(0);
  const [pastTabs, setPastTabs] = useState(false);
  const pinned = Boolean(tabs) && pastTabs;
  const page = (
    <ScrollView
      {...kept}
      ref={scroller}
      scrollEnabled={!locked}
      style={backdrop ? styles.over : styles.fill}
      contentContainerStyle={styles.grow}
      onScroll={(event) => {
        setPastTabs(event.nativeEvent.contentOffset.y > bodyTop + tabsTop - insets.top);
        onScroll?.(event);
      }}
      scrollEventThrottle={32}
      // The number keys have no Done, so pulling the page down puts them away.
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled">
      {banner}
      <View style={styles.body} onLayout={({ nativeEvent }) => setBodyTop(nativeEvent.layout.y)}>
        {under}
        <View
          style={[
            styles.content,
            {
              maxWidth: wide ? maxContentWidth : maxReadingWidth,
              paddingTop: banner ? space.lg : insets.top + space.md,
              paddingBottom: insets.bottom + space.lg + covered,
              paddingLeft: space.lg + insets.left,
              paddingRight: space.lg + insets.right,
            },
          ]}>
          {top}
          {tabs && (
            <View
              onLayout={({ nativeEvent }) => setTabsTop(nativeEvent.layout.y)}
              // The pinned copy speaks for it.
              accessibilityElementsHidden={pinned}
              aria-hidden={pinned}>
              {tabs(false)}
            </View>
          )}
          {children}
        </View>
      </View>
    </ScrollView>
  );
  if (!backdrop && !tabs) return page;
  return (
    <View style={styles.fill}>
      {backdrop}
      {page}
      {pinned && tabs && (
        <View
          style={[
            styles.pinned,
            {
              paddingTop: insets.top,
              paddingLeft: space.lg + insets.left,
              paddingRight: space.lg + insets.right,
            },
          ]}>
          {tabs(true)}
        </View>
      )}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    over: { flex: 1 },
    pinned: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.background },
    grow: { flexGrow: 1 },
    body: { flexGrow: 1, overflow: 'hidden' },
    content: { flexGrow: 1, width: '100%', alignSelf: 'center', gap: 18 },
  });
