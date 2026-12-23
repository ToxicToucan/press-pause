import { Pressable } from 'react-native';

import type { Theme } from '@/theme';

import { AppText } from './app-text';

type Props = { onPress: () => void; tone?: keyof Theme['colors'] };

export function BackLink({ onPress, tone = 'link' }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      onPress={onPress}
      style={{ alignSelf: 'flex-start' }}>
      <AppText variant="control" tone={tone}>
        &lt; Back
      </AppText>
    </Pressable>
  );
}
