/** In place of a guide that can't show here, with another way to open it. */

import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';

type Props = {
  words: string;
  /** What the button says. */
  label?: string;
  /** Left out where nothing else can open it. */
  onOutside?: () => void;
};

/** What stands where a guide should be when it can't be shown, with another way to open it. */
export const NoGuide = ({ words, label = 'Open in browser', onOutside }: Props) => (
  <View style={styles.middle}>
    <AppText style={styles.words}>{words}</AppText>
    {onOutside && <Button label={label} kind="quiet" onPress={onOutside} />}
  </View>
);

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg },
  words: { textAlign: 'center' },
});
