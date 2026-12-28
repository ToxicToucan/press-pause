import { createContext, useRef, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { borderWidth, space, useTheme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { Button } from './button';
import { InPageColors } from './page-colors';
import { rectOf, type Rect } from './rect';
import { TabGlyph } from './tab-box';
import { useRaisedUndo } from './undo';

/** Where Open was on the back of the box that was opened last. */
let spot: Rect | null = null;
export const keepOpenSpot = (rect: Rect | null) => {
  spot = rect;
};

/** Whether the page has its way back at the bottom, so it needs none on top. */
export const HasCaseBack = createContext(false);

const buttonHeight = 60;

/**
 * The page of a game that was opened from its box, with Back where Open was, so the same thumb goes in and
 * out. Where the main tabs were under Open, it is as low as it can be instead of leaving their room empty.
 */
export function WithCaseBack({ gameId, onPress, children }: PropsWithChildren<{ gameId: string; onPress: () => void }>) {
  const insets = useScreenInsets();
  const view = useRef<ViewInstance>(null);
  const [open] = useState(spot);
  const [page, setPage] = useState<Rect | null>(null);
  const under = page && open ? page.y + page.height - open.y - open.height : null;
  // Folding the phone moves everything, and then it takes its own place.
  const fits = page !== null && open !== null && under !== null && under >= 0 && open.x + open.width <= page.x + page.width;
  const bottom = fits && under < 60 ? under : Math.max(insets.bottom, space.md);
  const sides = fits
    ? { marginLeft: open.x - page.x, width: open.width }
    : { marginLeft: insets.left + space.lg, marginRight: insets.right + space.lg };
  const height = space.sm + buttonHeight + bottom;
  useRaisedUndo(height);
  return (
    <View ref={view} collapsable={false} onLayout={() => setPage(rectOf(view.current))} style={styles.fill}>
      <HasCaseBack value={true}>
        <View style={styles.fill}>{children}</View>
      </HasCaseBack>
      <InPageColors gameId={gameId} setsClock={false}>
        <Bar height={height}>
          <View style={sides}>
            <Button
              label="Back"
              accessibilityHint="Shuts the box again"
              kind="quiet"
              tall
              icon={(color) => <TabGlyph name="back" color={color} />}
              onPress={onPress}
            />
          </View>
        </Bar>
      </InPageColors>
    </View>
  );
}

function Bar({ height, children }: PropsWithChildren<{ height: number }>) {
  const { colors } = useTheme();
  return (
    <View style={[styles.bar, { height, backgroundColor: colors.background, borderColor: colors.line }]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { borderTopWidth: borderWidth, paddingTop: space.sm - borderWidth },
});
