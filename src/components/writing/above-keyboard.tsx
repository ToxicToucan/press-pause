/** Keeps a text box in sight above the keyboard. */

import { createContext, use, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { scrollToSee } from '@/domain/basics/boxes';
import { isMotionReduced } from '@/state/haptics';
import { space } from '@/theme';

import { PageScroll } from '@/components/page/page-scroll';
import { rectOf } from '@/components/ui/rect';

/** Whether a page slides up over the others. iOS then starts it a little below the top of the screen. */
export const SheetContext = createContext(false);

/** A page that ends at the keys. On a sheet, React Native leaves out how far down that starts. */
export function AboveKeyboard({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const isSheet = use(SheetContext);
  const window = useWindowDimensions();
  const [height, setHeight] = useState<number | null>(null);
  return (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, style]}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      keyboardVerticalOffset={isSheet && height ? Math.max(0, window.height - height) : 0}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      {children}
    </KeyboardAvoidingView>
  );
}

/** The page has its new size by then, and iOS is done scrolling. */
const settleMs = 80;

/** A busy phone may give the page its new size later, and it can't scroll that far before. So look again. */
const lookAgainMs = 400;

/** Cancel and Save, or the tabs, stay on top of a page that scrolls. */
const barHeight = 60;

/**
 * Scrolls the page so the text box someone types in is above the keys. iOS only does that when the page
 * could scroll before the keys came. A large box covers its page instead, in `WritingSheet`. `under` is how
 * much of what comes after the box should be in sight too.
 */
export function useAboveKeyboard(under = 0) {
  const box = useRef<ViewInstance>(null);
  const page = use(PageScroll);
  const top = use(SafeAreaInsetsContext)?.top ?? 0;
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (!isTyping || !page) return;
    const waits: ReturnType<typeof setTimeout>[] = [];
    const wait = (then: () => void, ms = settleMs) => waits.push(setTimeout(then, ms));
    // Scrolls until the field and what is under it are above the keys.
    const see = (keysTop: number) => {
      const [field, view] = [rectOf(box.current), rectOf(page.scroller.current as ViewInstance | null)];
      if (!field || !view) return;
      const distance = scrollToSee(
        { y: field.y, height: field.height + under },
        {
          top: view.y + top + barHeight,
          bottom: Math.min(view.y + view.height, keysTop) - space.md,
        },
      );
      if (distance > 0)
        page.scroller.current?.scrollTo({ y: page.place() + distance, animated: !isMotionReduced() });
    };
    // The keys are there. The page still moves for a moment, so this waits a little and looks a second
    // time.
    const come = (keysTop: number) =>
      wait(() => {
        const view = rectOf(page.scroller.current as ViewInstance | null);
        if (!view) return;
        // A page that doesn't end at the keys needs room under it to scroll that far.
        const covered = view.y + view.height - keysTop;
        if (covered > 0) page.makeRoom?.(covered);
        wait(() => see(keysTop));
        wait(() => see(keysTop), lookAgainMs);
      });
    const keys = Keyboard.isVisible() ? Keyboard.metrics() : undefined;
    if (keys) come(keys.screenY);
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) =>
      come(endCoordinates.screenY),
    );
    return () => {
      shown.remove();
      waits.forEach(clearTimeout);
    };
  }, [isTyping, page, top, under]);

  return { box, setIsTyping };
}

/** The room under a page while the keys cover its end. */
export function useKeyboardRoom() {
  const [room, makeRoom] = useState(0);
  useEffect(() => {
    if (room === 0) return;
    const hidden = Keyboard.addListener('keyboardDidHide', () => makeRoom(0));
    return () => hidden.remove();
  }, [room]);
  return { room, makeRoom };
}
