/** Back, at the top of a page. */

import { Pressable } from 'react-native';

import type { Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useStripBack } from './strip-back';

type Props = { onPress: () => void; tone?: keyof Theme['colors'] };

/** On iPhone Duo it is in the strip beside the page instead. */
export function BackLink({ onPress, tone = 'link' }: Props) {
  if (useStripBack(onPress)) return null;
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
