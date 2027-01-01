/** The menu that slides up with what can be done to something. */

import { use, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '@/theme';
import { BoxContext } from '@/components/page/box-context';
import { SpringIn, useAnimatedNumber, usePullDown } from '@/components/touch/motion';
import { PageEnd } from '@/components/page/page-end';
import { PageScroll } from '@/components/page/page-scroll';
import { Panel } from '@/components/page/panel';
import { useKeyboardHeight } from '@/components/writing/use-keyboard-height';

import { Button } from './button';

export type MenuItem = {
  label: string;
  onPress: () => void;
  /** Shows something in the box it is about, so a closed one opens. */
  inside?: boolean;
};

type Props = {
  title: string;
  /** Shown above the actions, for choices that aren't one tap and done. */
  children?: ReactNode;
  items?: MenuItem[];
  /** For choices that are saved at once, where Cancel would sound like taking them back. */
  closeLabel?: string;
  /** Has a box to find something in: it stays at the top while its list gets shorter, and ends at the keys. */
  finds?: boolean;
  onClose: () => void;
};

/** A short list of actions over the page. A tap outside it closes it, and so does pulling it down. */
export function Menu({ title, children, items = [], closeLabel = 'Cancel', finds, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const keys = useKeyboardHeight();
  const page = use(PageScroll);
  // A menu taller than the screen scrolls, and then a finger that moves down is meant for that.
  const [room, setRoom] = useState(0);
  const [height, setHeight] = useState(0);
  const scrolls = height > room + 1;
  const down = useAnimatedNumber(0);
  const pull = usePullDown(
    (by) => down.setValue(by),
    () => Animated.timing(down, { toValue: 0, duration: 120, useNativeDriver: false }).start(),
    onClose,
  );
  return (
    <Modal
      transparent
      // It opens and closes at once, so what was picked never waits for it.
      animationType="none"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}>
      <Pressable accessible={false} onPress={onClose} style={styles.shade} />
      <View
        pointerEvents="box-none"
        style={[
          styles.place,
          finds && styles.atTop,
          {
            paddingTop: insets.top + space.sm,
            paddingBottom: Math.max(insets.bottom, finds ? keys : 0) + space.sm,
            paddingLeft: insets.left + space.lg,
            paddingRight: insets.right + space.lg,
          },
        ]}>
        <Animated.View
          {...(scrolls ? undefined : pull)}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[styles.menu, { transform: [{ translateY: down }] }]}>
          {/* Scrolls when large text makes it taller than the screen. */}
          <ScrollView
            bounces={false}
            scrollEnabled={scrolls}
            onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
            onContentSizeChange={(_, tall) => setHeight(tall)}
            keyboardShouldPersistTaps="handled"
            style={styles.scroll}>
            <SpringIn from="small">
              {/* It can be opened from a box, and isn't one. */}
              <BoxContext value={null}>
                <PageEnd off>
                  {/* Typing in it leaves the page behind it where it is. */}
                  <PageScroll value={finds ? null : page}>
                    <Panel main label={title}>
                      {children}
                      {items.length > 0 && (
                        <View style={styles.items}>
                          {items.map(({ label, onPress }) => (
                            <View key={label} style={styles.item}>
                              <Button
                                label={label}
                                kind="quiet"
                                small
                                fills
                                onPress={() => {
                                  onClose();
                                  onPress();
                                }}
                              />
                            </View>
                          ))}
                        </View>
                      )}
                      <Button label={closeLabel} kind="quiet" onPress={onClose} />
                    </Panel>
                  </PageScroll>
                </PageEnd>
              </BoxContext>
            </SpringIn>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  place: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  atTop: { justifyContent: 'flex-start' },
  menu: { width: '100%', maxWidth: 360, flexShrink: 1 },
  scroll: { flexGrow: 0 },
  // Two side by side, or one when its words need the room.
  items: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  item: { flexGrow: 1, flexBasis: '40%' },
});
