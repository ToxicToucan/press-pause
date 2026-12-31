/**
 * The Back button at the end of that strip. What opens over a page says so with `useStripBack`, and
 * Back closes it first. Android's own Back does the same.
 */

import { router, useIsFocused, usePathname } from 'expo-router';
import {
  createContext,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type PropsWithChildren,
} from 'react';
import { StyleSheet, View } from 'react-native';

import { tabPaths } from '@/config/main-tabs';
import { useShortcut } from '@/state/shortcuts';
import { space } from '@/theme';
import { useClockHeight, useLayout, useScreenInsets } from '@/theme/layout';

import { useBackKey } from './back-key';
import { ActionBox, useTabLine } from './tab-box';

type Press = () => void;
/** Adds a way back, and gives how to take it away again. */
type AddBack = (press: Press, label?: string) => () => void;
/** `label` says it in other words than Back, such as Put back for a box. */
type Way = { press: Press; label?: string };

const StripBackContext = createContext<AddBack | null>(null);

/** Every way back of a page. The last one that came is the one to take, such as a window over the page. */
function useWaysBack() {
  const [ways, setWays] = useState<readonly Way[]>([]);
  const add = useCallback<AddBack>((press, label) => {
    const way = { press, label };
    setWays((now) => [...now, way]);
    return () => setWays((now) => now.filter((one) => one !== way));
  }, []);
  const last = ways.at(-1);
  useBackKey(() => last?.press(), last !== undefined);
  return { back: last ?? null, add };
}

type SetTabBack = (tab: string, back: Way | null) => void;
const TabBacksContext = createContext<{ backs: Record<string, Way | null>; set: SetTabBack } | null>(null);

/** Around the main tabs. Their strip is outside of the pages, so what each page has open is kept here. */
export function TabBacks({ children }: PropsWithChildren) {
  const [backs, setBacks] = useState<Record<string, Way | null>>({});
  const set = useCallback<SetTabBack>((tab, back) => setBacks((now) => ({ ...now, [tab]: back })), []);
  const value = useMemo(() => ({ backs, set }), [backs, set]);
  return <TabBacksContext value={value}>{children}</TabBacksContext>;
}

/** Around the page of one main tab. */
export function TabBackPage({ tab, children }: PropsWithChildren<{ tab: string }>) {
  const { back, add } = useWaysBack();
  const set = use(TabBacksContext)?.set;
  const isHere = usePathname() === tabPaths[tab as keyof typeof tabPaths];
  const goHome = tab === 'index' ? null : () => router.navigate('/');
  useShortcut('back', isHere ? (back?.press ?? goHome) : null);
  useLayoutEffect(() => {
    set?.(tab, back);
  }, [set, tab, back]);
  return <StripBackContext value={add}>{children}</StripBackContext>;
}

/** What closes the thing that is open on a main tab, or null when nothing is. */
export const useTabBack = (tab: string) => use(TabBacksContext)?.backs[tab] ?? null;

/** The way back at the end of the strip that holds the clock on iPhone Duo. It stays while the page scrolls. */
export const StripBack = ({ onPress, label = 'Back' }: { onPress: () => void; label?: string }) => (
  <StripEnd icon="back" label={label} accessibilityLabel={label} onPress={onPress} />
);

/** For a page that draws its own Back: the key for it on a PC. */
export function BackKey({ onPress }: { onPress: () => void }) {
  useShortcut('back', useIsFocused() ? onPress : null);
  return null;
}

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
  const { back, add } = useWaysBack();
  useShortcut('back', useIsFocused() ? (back?.press ?? null) : null);
  const { rail, inClockStrip } = useLayout();
  const top = useClockHeight();
  const insets = useScreenInsets();
  const line = useTabLine(rail === 'left' ? 'right' : 'left');
  const side = rail ?? 'right';
  return (
    <StripBackContext value={add}>
      <View style={styles.fill}>
        {children}
        {inClockStrip && back && (
          <View style={[styles.column, { top, [side]: 0, width: insets[side] }]}>
            <View style={[line, styles.fill]} />
            <StripBack onPress={back.press} label={back.label} />
          </View>
        )}
      </View>
    </StripBackContext>
  );
}

/**
 * Puts `onPress` in the strip, below the clock and in reach of the thumb. False where there is no strip. For what
 * opens over a page, `isOn` says when it is open. It is kept without a strip too, so folding the phone can't mix
 * up which one came last.
 */
export function useStripBack(onPress: () => void, isOn = true, label?: string) {
  const add = use(StripBackContext);
  const isShown = useLayout().inClockStrip && add !== null;
  const latest = useRef(onPress);
  useLayoutEffect(() => {
    latest.current = onPress;
  });
  useLayoutEffect(() => {
    if (isOn) return add?.(() => latest.current(), label);
  }, [isOn, add, label]);
  return isShown;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { position: 'absolute', bottom: 0 },
});
