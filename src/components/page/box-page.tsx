/** A page made of boxes that can be shut, moved and grown. Give it a list of boxes and it does the rest. */

import { useScrollToTop } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { fromParts, moveBox, movesFor, placeBox, toParts, type Part } from '@/domain/basics/boxes';
import { useClosedBoxes } from '@/state/closed-boxes';
import { useJournal } from '@/state/journal-context';
import { useBoxOrder, type BoxOrder } from '@/state/preferences';
import { space, useTheme } from '@/theme';
import { useLayout } from '@/theme/layout';
import { AboveKeyboard } from '@/components/writing/above-keyboard';
import { ArrangeBar, TapAwayView, useArranging } from '@/components/touch/arrange';
import { useUndo } from '@/components/ui/undo';

import { Box } from './box';
import { coveredBy, FullWindow } from './full-window';
import { useKeptPlace } from './keep-scroll-place';
import { Screen } from './screen';

type Props<T extends string> = {
  /** What comes above the boxes, such as the title. */
  top: ReactNode;
  /** Stays at the bottom of the screen, above the keys. */
  footer?: ReactNode;
  /** What the boxes are saved under when shut, such as "options". */
  name: string;
  /** The setting that keeps their order. Without one they stay where they are, such as months. */
  order?: BoxOrder;
  /** What comes after the boxes. */
  bottom?: ReactNode;
  /** Those that stay shut until the player opens them once. */
  startShut?: readonly NoInfer<T>[];
  /** Each box by what it is called, in the order they start in. */
  boxes: Record<T, string>;
  /** Two columns where there is room, for boxes that stay where they are. */
  pairs?: boolean;
  /** What is in each of them: one Panel with the same name. Null leaves the box out. */
  children: Record<T, ReactNode>;
};

/**
 * A page of boxes that work as on a game's page: they shut, fill the page and move. All of them always
 * show, so none can be hidden.
 */
export function BoxPage<T extends string>({
  top,
  footer,
  bottom,
  name,
  order,
  boxes,
  startShut,
  pairs,
  children,
}: Props<T>) {
  const { twoPane } = useLayout();
  const inPairs = Boolean(pairs) && twoPane;
  const { colors } = useTheme();
  const { settings } = useJournal();
  const offer = useUndo();
  const closed = useClosedBoxes();
  const saved = useBoxOrder(order);
  const [full, setFull] = useState<T | null>(null);
  const { scroller, place, remember } = useKeptPlace();
  useScrollToTop(scroller);
  // The saved order, with boxes that are new in this version put in. What has nothing to show isn't drawn.
  const parts = toParts(saved ?? null, Object.keys(boxes) as T[]);
  const visible = parts.map(({ id }) => id).filter((id) => children[id] !== null);
  const arrange = async (next: Part[]) => {
    if (order) await settings.set(order, fromParts(next));
  };
  const arranger = useArranging({
    scroller,
    place,
    order: fromParts(parts),
    onDrop: (part, spot) => {
      const next = placeBox(parts, part, spot);
      if (next === parts) return false;
      const save = () => arrange(next);
      save().then(
        () => offer(`Moved ${boxes[part as T]}`, () => arrange(parts)),
        () => offer("That didn't save", save, 'Try again'),
      );
      return true;
    },
  });
  if (saved === undefined || !closed) return <Screen />;

  // Draws one box. The same function draws it in its place and filling the screen.
  const box = (part: T, isFull = false) => (
    <Box
      key={part}
      id={`${name}.${part}`}
      part={part}
      arranger={arranger}
      closed={closed}
      moves={order ? movesFor(part, visible) : []}
      stays={!order}
      onMove={(to) => arrange(moveBox(parts, part, to, visible))}
      isHidden={false}
      startsShut={startShut?.includes(part)}
      isFull={isFull}
      onFull={(next) => setFull(next ? part : null)}>
      {children[part]}
    </Box>
  );
  // On a wide screen the boxes stand in two columns, taking turns, so the order still reads from left to
  // right.
  const page = (
    <TapAwayView away={arranger.away} style={styles.fill}>
      <View style={styles.fill} {...coveredBy(full)}>
        <Screen
          wide={inPairs}
          scroller={scroller}
          locked={arranger.isLocked}
          onScroll={({ nativeEvent }) => remember(nativeEvent.contentOffset.y)}>
          {top}
          {inPairs ? (
            <View style={styles.columns}>
              {[0, 1].map((side) => (
                <View key={side} style={styles.column}>
                  {visible.filter((_, index) => index % 2 === side).map((part) => box(part))}
                </View>
              ))}
            </View>
          ) : (
            visible.map((part) => box(part))
          )}
          {bottom}
        </Screen>
      </View>
      <FullWindow full={full} onBack={() => setFull(null)} viewOf={arranger.viewOf}>
        {(part) => box(part, true)}
      </FullWindow>
      {arranger.isOn && !arranger.isOnce && <ArrangeBar onDone={arranger.stop} />}
    </TapAwayView>
  );
  if (!footer) return page;
  return (
    <AboveKeyboard style={{ backgroundColor: colors.background }}>
      {page}
      {footer}
    </AboveKeyboard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  column: { flex: 1, gap: 18 },
});
