/** The whole screen when something can't go on, with a button to try again. */

import { View } from 'react-native';

import { space, useTheme } from '@/theme';
import { PauseMark } from '@/components/session/pause-mark';

import { AppText } from './app-text';
import { Button } from './button';

type Props = { title: string; message: string; detail?: string; onRetry: () => void };

/** What shows when the app can't go on, with a way to try again. */
export function ErrorScreen({ title, message, detail, onRetry }: Props) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        gap: space.lg,
        padding: space.xl,
        backgroundColor: colors.background,
      }}>
      <PauseMark height={48} />
      <AppText variant="screenTitle">{title}</AppText>
      <AppText>{message}</AppText>
      {detail ? (
        <AppText variant="small" selectable>
          {detail}
        </AppText>
      ) : null}
      <Button label="Try again" onPress={onRetry} />
    </View>
  );
}
