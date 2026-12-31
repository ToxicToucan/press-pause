/** A question that has to be answered before something large happens. */

import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useShortcut } from '@/state/shortcuts';
import { space } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { SpringIn } from '@/components/touch/motion';
import { PageEnd } from '@/components/page/page-end';
import { Panel } from '@/components/page/panel';
import { useBackKey } from '@/components/tabs/back-key';

type Props = {
  title: string;
  children: ReactNode;
  /** Always in sight. What is above them scrolls when it is too much for the screen. */
  buttons: ReactNode;
  onCancel: () => void;
};

/** The title bar, and the room in and around the window. */
const around = 120;

/**
 * A question that has to be answered, over the whole page. Unlike a `Menu`, a tap beside it does nothing.
 * It is part of the page and no `Modal`, because iOS may not open one while a file picker is going away.
 */
export function PopUp({ title, children, buttons, onCancel }: Props) {
  useShortcut('back', onCancel);
  const insets = useScreenInsets();
  useBackKey(onCancel);
  const [height, setHeight] = useState(0);
  const [below, setBelow] = useState(0);
  // What is left for the words. When that isn't enough they scroll, and the buttons always stay in sight.
  const room = height - insets.top - insets.bottom - below - around;
  return (
    <View
      accessibilityViewIsModal
      onAccessibilityEscape={onCancel}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={[
        StyleSheet.absoluteFill,
        styles.shade,
        {
          paddingTop: insets.top + space.sm,
          paddingBottom: insets.bottom + space.sm,
          paddingLeft: insets.left + space.lg,
          paddingRight: insets.right + space.lg,
        },
      ]}>
      <SpringIn from="small" style={styles.window}>
        <PageEnd off>
          <Panel main label={title}>
            <ScrollView
              bounces={false}
              style={[styles.scroll, height > 0 && { maxHeight: Math.max(room, 80) }]}
              contentContainerStyle={styles.words}>
              {children}
            </ScrollView>
            <View style={styles.buttons} onLayout={({ nativeEvent }) => setBelow(nativeEvent.layout.height)}>
              {buttons}
            </View>
          </Panel>
        </PageEnd>
      </SpringIn>
    </View>
  );
}

const styles = StyleSheet.create({
  shade: { backgroundColor: 'rgba(0, 0, 0, 0.55)', justifyContent: 'center', alignItems: 'center' },
  window: { width: '100%', maxWidth: 420 },
  scroll: { flexGrow: 0 },
  words: { gap: space.sm },
  buttons: { gap: space.sm },
});
