import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLayout } from '@/theme/layout';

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
  return (
    <View style={[sideBySide ? styles.row : styles.stack, lifted && styles.above]}>
      <View style={[styles.stack, sideBySide && styles.half, lifted === 'first' && styles.above]}>
        {first}
      </View>
      {second ? <View style={[styles.stack, sideBySide && styles.half]}>{second}</View> : null}
    </View>
  );
}

export const liftedPane = (heldId: string | null, first: readonly string[]) =>
  heldId === null ? null : first.includes(heldId) ? 'first' : 'second';

const styles = StyleSheet.create({
  stack: { gap: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  above: { zIndex: 1 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});
