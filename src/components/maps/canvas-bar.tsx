/** The bar over a map or the board. */

import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useLayout, useScreenInsets } from '@/theme/layout';

import { BackLink } from '@/components/tabs/back-link';
import { useStripBack } from '@/components/tabs/strip-back';

/** The bar over a map or a board, as low as it can be. Its buttons are the children. */
export function CanvasBar({
  title,
  onBack,
  children,
}: PropsWithChildren<{ title: ReactNode; onBack: () => void }>) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  // Beside the clock on iPhone Duo, Back is in the strip and the title takes its place.
  const { inClockStrip } = useLayout();
  useStripBack(onBack);
  return (
    <View style={[styles.bar, { paddingTop: insets.top + space.xs }]}>
      <View style={styles.row}>
        {inClockStrip ? <View style={styles.title}>{title}</View> : <BackLink onPress={onBack} />}
        <View style={styles.buttons}>{children}</View>
      </View>
      {!inClockStrip && title}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      paddingHorizontal: space.md,
      paddingBottom: space.sm,
      gap: space.sm,
      borderBottomWidth: borderWidth,
      borderColor: colors.mainLine,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    // A long name gives way to the buttons.
    title: { flex: 1 },
    buttons: { flexDirection: 'row', gap: space.sm, marginLeft: 'auto' },
  });
