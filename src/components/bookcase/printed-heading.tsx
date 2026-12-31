/** A heading on the back of a box, printed on a plain block in the color of the cover. */

import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { inkOn } from '@/theme/ink';

/** A heading as it is printed on a box: letters on a block of color. */
export const PrintedHeading = ({ words, color }: { words: string; color: string }) => (
  <View style={[styles.block, { backgroundColor: color }]}>
    <AppText variant="label" accessibilityRole="header" style={{ color: inkOn(color, '#111111') }}>
      {words}
    </AppText>
  </View>
);

const styles = StyleSheet.create({
  block: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 3 },
});
