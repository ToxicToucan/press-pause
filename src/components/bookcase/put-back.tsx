/** Puts a box that is up close back on its shelf. It is where Back is on the other pages. */

import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { TabGlyph } from '@/components/tabs/tab-box';
import { space } from '@/theme';
import { useLayout, useScreenInsets } from '@/theme/layout';

export const putBackWords = 'Put back';
/** The room it takes at the top of what is under it. */
export const putBackHeight = 50;

/** Whether it is there. The strip beside the clock of an iPhone Duo has it instead. */
export const usePutBack = () => !useLayout().inClockStrip;

/** The same button in the same spot over the box, its open case and its back. */
export function PutBack({ onPress }: { onPress: () => void }) {
  const insets = useScreenInsets();
  if (!usePutBack()) return null;
  return (
    <View style={[styles.place, { left: insets.left + space.md, top: insets.top }]}>
      <Button
        label={putBackWords}
        kind="quiet"
        small
        largest={1.2}
        icon={(color) => <TabGlyph name="back" color={color} />}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({ place: { position: 'absolute' } });
