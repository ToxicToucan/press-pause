/** Two groups, under each other or side by side. */

import { use, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { space } from '@/theme';
import { usePageSize, useLayout } from '@/theme/layout';

import { PageEnd } from './page-end';
import { PageScroll } from './page-scroll';
import { rectOf } from '@/components/ui/rect';

/**
 * Two groups that stack on a narrow screen and sit side by side on a wide one.
 * Only styles change between the two, so folding the phone loses nothing.
 */
export function Panes({
  first,
  second,
  lifted,
}: {
  first: ReactNode;
  second?: ReactNode;
  /** The one that something is dragged from, so that it stays above everything else. */
  lifted?: 'first' | 'second' | null;
}) {
  const { twoPane } = useLayout();
  const sideBySide = twoPane && Boolean(second);
  const place = useRef<ViewInstance>(null);
  const page = use(PageScroll);
  const { height } = usePageSize();
  /** How tall a column has to be to reach the end of the screen. The longer one never stretches the other. */
  const [room, setRoom] = useState(0);
  // What is above can change at any time, and the same number again draws nothing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const [here, start] = [rectOf(place.current), rectOf(page?.start?.current)];
    if (!sideBySide || !here || !start) return;
    setRoom(Math.max(0, Math.round(height - space.lg - (here.y - start.y))));
  });
  const half = sideBySide && [styles.half, { minHeight: room }];
  return (
    <View
      ref={place}
      collapsable={false}
      style={[styles.fill, sideBySide ? styles.row : styles.stack, lifted && styles.above]}>
      <View style={[styles.stack, !second && styles.fill, half, lifted === 'first' && styles.above]}>
        <PageEnd own={sideBySide}>{first}</PageEnd>
      </View>
      {second ? (
        <View style={[styles.stack, styles.fill, half]}>
          <PageEnd own={sideBySide}>{second}</PageEnd>
        </View>
      ) : null}
    </View>
  );
}

export const liftedPane = (heldId: string | null, first: readonly string[]) =>
  heldId === null ? null : first.includes(heldId) ? 'first' : 'second';

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  stack: { gap: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  above: { zIndex: 1 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});
