/** A small name with its value under it. */

import { View } from 'react-native';

import { AppText } from './app-text';

/** A small name above its value, for columns too narrow to put them side by side. */
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <AppText variant="small">{label}</AppText>
      <AppText>{value}</AppText>
    </View>
  );
}
