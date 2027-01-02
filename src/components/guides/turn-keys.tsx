/** The large arrows under a guide in Focus Mode, to go on with a thumb while the eyes are on the TV. */

import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { TabGlyph } from '@/components/tabs/tab-box';
import { Stays } from '@/components/touch/stays';
import { Button } from '@/components/ui/button';
import { space } from '@/theme';

type Props = PropsWithChildren<{
  /** Only the arrows, while the other buttons are away. */
  alone: boolean;
  onTurn: (isDown: boolean) => void;
}>;

/**
 * Further is the one that gets tapped most, so it is the larger one and has the corner. Turning a page
 * doesn't bring back the buttons that left.
 */
export const TurnKeys = ({ alone, onTurn, children }: Props) => (
  <Stays style={styles.row}>
    <View style={styles.back}>
      <Button
        label=""
        tall
        kind="quiet"
        accessibilityLabel="Back up in the guide"
        icon={(color) => <TabGlyph name="up" color={color} />}
        onPress={() => onTurn(false)}
      />
    </View>
    {!alone && <View style={styles.middle}>{children}</View>}
    <View style={styles.on}>
      <Button
        label=""
        tall
        accessibilityLabel="Further in the guide"
        icon={(color) => <TabGlyph name="down" color={color} />}
        onPress={() => onTurn(true)}
      />
    </View>
  </Stays>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  back: { width: 60 },
  middle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  on: { flex: 1, minWidth: 60 },
});
