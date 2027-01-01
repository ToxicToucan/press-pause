/** What nearly every page is built in. It takes care of the clock, the edges, scrolling and the width. */

import { useMemo, useRef, useState, type PropsWithChildren, type ReactNode, type RefObject } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
  type ViewInstance,
} from 'react-native';

import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, maxReadingWidth, useScreenInsets } from '@/theme/layout';
import { useKeyboardRoom } from '@/components/writing/above-keyboard';
import { TrashBin, useBin, type Bin } from '@/components/touch/trash-bin';
import { usePageBottom } from '@/components/ui/undo';

import { DraftTrouble } from './draft-trouble';
import { PageEnd } from './page-end';
import { PageScroll } from './page-scroll';
import { StillSheet } from './still-sheet';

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
  bin: given,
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
  scroller?: RefObject<ScrollViewInstance | null>;
  /** Keeps the page still while something on it is dragged. */
  locked?: boolean;
  /** The trash bin to draw, for a page that moves things itself. */
  bin?: Bin;
}>) {
  const insets = useScreenInsets();
  const bottom = usePageBottom();
  const styles = useStyles(makeStyles);
  const [bodyTop, setBodyTop] = useState(0);
  const [tabsTop, setTabsTop] = useState(0);
  const [pastTabs, setPastTabs] = useState(false);
  // A finger can be on the pinned copy while the page goes back to the top, so it stays until that is over.
  const [staysPinned, setStaysPinned] = useState(false);
  const pinned = Boolean(tabs) && (pastTabs || staysPinned);
  if (staysPinned !== (pinned && Boolean(locked))) setStaysPinned(pinned && Boolean(locked));
  const own = useRef<ScrollViewInstance>(null);
  const page = scroller ?? own;
  const offset = useRef(0);
  const start = useRef<ViewInstance>(null);
  const [isHeld, setIsHeld] = useState(false);
  const { room, makeRoom } = useKeyboardRoom();
  const ownBin = useBin();
  const bin = given ?? ownBin;
  const scroll = useMemo(
    () => ({ scroller: page, place: () => offset.current, start, lock: setIsHeld, makeRoom, bin }),
    [page, makeRoom, bin],
  );
  const view = (
    <ScrollView
      ref={page}
      scrollEnabled={!locked && !isHeld}
      style={backdrop ? styles.over : styles.fill}
      contentContainerStyle={styles.grow}
      onScroll={(event) => {
        offset.current = event.nativeEvent.contentOffset.y;
        setPastTabs(event.nativeEvent.contentOffset.y > bodyTop + tabsTop - insets.top);
        onScroll?.(event);
      }}
      scrollEventThrottle={32}
      // The number keys have no Done, so pulling the page down puts them away.
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled">
      <View ref={start} collapsable={false} />
      {banner}
      <View style={styles.body} onLayout={({ nativeEvent }) => setBodyTop(nativeEvent.layout.y)}>
        {under}
        <View
          style={[
            styles.content,
            {
              maxWidth: wide ? maxContentWidth : maxReadingWidth,
              paddingTop: banner ? space.lg : insets.top + space.md,
              paddingBottom: bottom + room,
              paddingLeft: space.lg + insets.left,
              paddingRight: space.lg + insets.right,
            },
          ]}>
          <DraftTrouble />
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
          <PageScroll value={scroll}>
            <PageEnd own>{children}</PageEnd>
          </PageScroll>
        </View>
        {(locked || isHeld) && <StillSheet />}
      </View>
    </ScrollView>
  );
  return (
    <View style={styles.fill}>
      {backdrop}
      {view}
      {pinned && tabs && (
        <View style={styles.pinned}>
          {/* As wide as the page under it, or the row would jump to the sides of an open iPhone Duo. */}
          <View
            style={[
              styles.column,
              {
                maxWidth: wide ? maxContentWidth : maxReadingWidth,
                paddingTop: insets.top,
                paddingLeft: space.lg + insets.left,
                paddingRight: space.lg + insets.right,
              },
            ]}>
            {tabs(true)}
          </View>
        </View>
      )}
      <TrashBin bin={bin} />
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
    column: { width: '100%', alignSelf: 'center' },
    content: { flexGrow: 1, width: '100%', alignSelf: 'center', gap: 18 },
  });
