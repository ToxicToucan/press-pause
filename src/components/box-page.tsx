import { useScrollToTop } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { fromParts, moveBox, movesFor, placeBox, toParts, type Part } from '@/domain/boxes';
import { useBoxOrder, useClosedBoxes, useJournal, type BoxOrder } from '@/state/journal-provider';

import { AppText } from './app-text';
import { ArrangeBar, TapAwayView, useArranging } from './arrange';
import { Box } from './box';
import { coveredBy, FullWindow } from './full-window';
import { useKeptPlace } from './kept-place';
import { Screen } from './screen';
import { useUndo } from './undo';

type Props<T extends string> = {
  title: string;
  /** What the boxes are saved under when shut, such as "options". */
  name: string;
  /** The setting that keeps their order. */
  order: BoxOrder;
  /** Each box by what it is called, in the order they start in. */
  boxes: Record<T, string>;
  /** What is in each of them: one Panel with the same name. */
  children: Record<T, ReactNode>;
};

/**
 * A page of boxes that work as on a game's page: they shut, fill the page and move. All of them always
 * show, so none can be hidden.
 */
export function BoxPage<T extends string>({ title, name, order, boxes, children }: Props<T>) {
  const { settings } = useJournal();
  const offer = useUndo();
  const closed = useClosedBoxes();
  const saved = useBoxOrder(order);
  const [full, setFull] = useState<T | null>(null);
  const { scroller, place, remember } = useKeptPlace();
  useScrollToTop(scroller);
  const parts = toParts(saved ?? null, Object.keys(boxes) as T[]);
  const visible = parts.map(({ id }) => id);
  const arrange = (next: Part[]) => settings.set(order, fromParts(next));
  const arranger = useArranging({
    scroller,
    place,
    onDrop: (part, spot) => {
      const next = placeBox(parts, part, spot);
      if (next === parts) return;
      const save = () => arrange(next);
      save().then(
        () => offer(`Moved ${boxes[part as T]}`, () => arrange(parts)),
        () => offer("That didn't save", save, 'Try again'),
      );
    },
  });
  if (saved === undefined || !closed) return <Screen />;

  const box = (part: T, isFull = false) => (
    <Box
      key={part}
      id={`${name}.${part}`}
      part={part}
      arranger={arranger}
      closed={closed}
      moves={movesFor(part, visible)}
      onMove={(to) => arrange(moveBox(parts, part, to, visible))}
      isHidden={false}
      isFull={isFull}
      onFull={(next) => setFull(next ? part : null)}>
      {children[part]}
    </Box>
  );
  return (
    <TapAwayView away={arranger.away} style={styles.fill}>
      <View style={styles.fill} {...coveredBy(full)}>
        <Screen
          scroller={scroller}
          locked={arranger.isLocked}
          onScroll={({ nativeEvent }) => remember(nativeEvent.contentOffset.y)}>
          <AppText variant="screenTitle">{title}</AppText>
          {visible.map((part) => box(part))}
        </Screen>
      </View>
      <FullWindow full={full} viewOf={arranger.viewOf}>
        {(part) => box(part, true)}
      </FullWindow>
      {arranger.isOn && !arranger.isOnce && <ArrangeBar onDone={arranger.stop} />}
    </TapAwayView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, overflow: 'hidden' } });
