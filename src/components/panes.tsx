import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLayout } from '@/theme/layout';

/**
 * Two groups that stack on a narrow screen and sit side by side on a wide one.
 * Only styles change between the two, so folding the phone loses nothing.
 */
export function Panes({ first, second }: { first: ReactNode; second?: ReactNode }) {
  const { twoPane } = useLayout();
  const sideBySide = twoPane && Boolean(second);
  return (
    <View style={sideBySide ? styles.row : styles.stack}>
      <View style={[styles.stack, sideBySide && styles.half]}>{first}</View>
      {second ? <View style={[styles.stack, sideBySide && styles.half]}>{second}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});
