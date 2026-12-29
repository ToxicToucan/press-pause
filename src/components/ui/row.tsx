/** A name and its value on one line. */

import { View } from 'react-native';

import { space } from '@/theme';

import { AppText } from './app-text';

/** A name on the left and a short value on the right. Wraps when text is large. */
export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md }}>
      <AppText numberOfLines={2} style={{ flexGrow: 1, flexShrink: 1 }}>
        {label}
      </AppText>
      <AppText variant="small">{value}</AppText>
    </View>
  );
}
