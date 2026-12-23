import {
  createContext,
  use,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type PropsWithChildren,
} from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';
import { useClockHeight, useLayout, useScreenInsets } from '@/theme/layout';

import { ActionBox, useTabLine } from './tab-box';

type SetBack = (back: (() => void) | null) => void;

const StripBackContext = createContext<SetBack | null>(null);

/** The way back at the end of the strip that holds the clock on iPhone Duo. It stays while the page scrolls. */
export const StripBack = ({ onPress }: { onPress: () => void }) => (
  <StripEnd icon="back" label="Back" accessibilityLabel="Back" onPress={onPress} />
);

/** The one button at the end of the strip. It is in the same spot on every page. */
export function StripEnd(
  props: Pick<ComponentProps<typeof ActionBox>, 'icon' | 'label' | 'accessibilityLabel' | 'onPress'>,
) {
  const line = useTabLine(useLayout().rail === 'left' ? 'right' : 'left');
  const { bottom } = useScreenInsets();
  return (
    <View style={[line, { paddingTop: space.sm, paddingBottom: bottom + space.sm }]}>
      <ActionBox {...props} fixed />
    </View>
  );
}

/** Around a page whose way back is also in the strip, where there is one. */
export function StripBackPage({ children }: PropsWithChildren) {
  const [back, setBack] = useState<{ press: () => void } | null>(null);
  const [set] = useState<SetBack>(() => (press: (() => void) | null) => setBack(press && { press }));
  const { rail, inClockStrip } = useLayout();
  const top = useClockHeight();
  const insets = useScreenInsets();
  const line = useTabLine(rail === 'left' ? 'right' : 'left');
  const side = rail ?? 'right';
  return (
    <StripBackContext value={set}>
      <View style={styles.fill}>
        {children}
        {inClockStrip && back && (
          <View style={[styles.column, { top, [side]: 0, width: insets[side] }]}>
            <View style={[line, styles.fill]} />
            <StripBack onPress={back.press} />
          </View>
        )}
      </View>
    </StripBackContext>
  );
}

/** Puts `onPress` in the strip, below the clock and in reach of the thumb. False where there is no strip. */
export function useStripBack(onPress: () => void) {
  const set = use(StripBackContext);
  const isShown = useLayout().inClockStrip && set !== null;
  const latest = useRef(onPress);
  useLayoutEffect(() => {
    latest.current = onPress;
  });
  useLayoutEffect(() => {
    if (!isShown) return;
    set(() => latest.current());
    return () => set(null);
  }, [isShown, set]);
  return isShown;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { position: 'absolute', bottom: 0 },
});
