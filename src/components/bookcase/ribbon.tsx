/** A heading on the back of a box, printed as a flag in the color of the cover. */

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { inkOn } from '@/theme/ink';

/** Its end is cut in steps, like everything drawn here. */
const steps = 'M0 0h4v1h-1v1h-1v1h-1v1h1v1h1v1h1v1h-4z';

export function Ribbon({ words, color }: { words: string; color: string }) {
  return (
    <View style={styles.ribbon}>
      <View style={[styles.flag, { backgroundColor: color }]}>
        <AppText variant="label" accessibilityRole="header" style={{ color: inkOn(color, '#111111') }}>
          {words}
        </AppText>
      </View>
      <Svg width={16} height="100%" viewBox="0 0 4 7" preserveAspectRatio="none">
        <Path d={steps} fill={color} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  ribbon: { flexDirection: 'row', alignSelf: 'flex-start', maxWidth: '100%' },
  flag: { flexShrink: 1, paddingLeft: 8, paddingRight: 6, paddingVertical: 3 },
});
