import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { PauseMark } from './icons';

type Props = { title: string; message: string; detail?: string; onRetry: () => void };

export function ErrorScreen({ title, message, detail, onRetry }: Props) {
  return (
    <View style={styles.screen}>
      <PauseMark size={56} />
      <AppText variant="title">{title}</AppText>
      <AppText tone="textMuted">{message}</AppText>
      {detail ? (
        <AppText variant="caption" selectable>
          {detail}
        </AppText>
      ) : null}
      <Button label="Try again" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: space.md,
    padding: space.xl,
    backgroundColor: colors.background,
  },
});
