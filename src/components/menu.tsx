import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '@/theme';

import { Button } from './button';
import { Panel } from './panel';

export type MenuItem = { label: string; onPress: () => void };

type Props = { title: string; items: MenuItem[]; onClose: () => void };

/** A short list of actions over the page. Tapping outside it closes it. */
export function Menu({ title, items, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}>
      <Pressable accessible={false} onPress={onClose} style={styles.shade} />
      <View
        pointerEvents="box-none"
        style={[
          styles.place,
          { paddingLeft: insets.left + space.lg, paddingRight: insets.right + space.lg },
        ]}>
        <View accessibilityViewIsModal style={styles.menu}>
          <Panel main label={title}>
            {items.map(({ label, onPress }) => (
              <Button
                key={label}
                label={label}
                kind="quiet"
                onPress={() => {
                  onClose();
                  onPress();
                }}
              />
            ))}
            <Button label="Cancel" kind="quiet" onPress={onClose} />
          </Panel>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  place: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  menu: { width: '100%', maxWidth: 360 },
});
