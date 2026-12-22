import { Pressable } from 'react-native';

import { AppText } from './app-text';

export function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      onPress={onPress}
      style={{ alignSelf: 'flex-start' }}>
      <AppText variant="control" tone="link">
        &lt; Back
      </AppText>
    </Pressable>
  );
}
