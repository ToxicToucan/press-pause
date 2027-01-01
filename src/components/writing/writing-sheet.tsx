/** A large text box, open over its page. */

import { useFocusEffect } from 'expo-router';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';

import { toggleTask } from '@/domain/writing/markdown';
import { editBetween, type Selection } from '@/domain/writing/markdown-edit';
import { isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { maxReadingWidth, minTop } from '@/theme/layout';
import { InsideWindow } from '@/components/ui/app-text';
import { HoldContext } from '@/components/page/box-context';
import { useTargets } from '@/components/notepad/link-targets';

import { FormatBar, type Writes } from './format-bar';
import { ShrinkIcon } from './mic-icon';
import { NoteEditor, type Editor } from './note-editor';
import { usePullDown } from '@/components/touch/motion';
import { useKeyboardHeight } from './use-keyboard-height';
import { BackToWords } from './writing-row';

const slideMs = 280;
/** About two lines of the page stay in sight over it, so it is clear that the page is still there. */
const pageInSight = 40;
/** The arrow is small, and the room around it takes the taps too. */
const arrowHeight = 26;

const stop = (event: GestureResponderEvent) => event.stopPropagation();
/**
 * To React this is still inside the box of the page. Without these, a finger that rests on the words, such as
 * to select one, would also hold that box, and its menu would open behind this.
 */
const ownTouches = {
  onStartShouldSetResponder: () => true,
  onTouchStart: stop,
  onTouchMove: stop,
  onTouchEnd: stop,
  onTouchCancel: stop,
};

/** Over everything, also over a page that slid up itself. The browser has no such window. */
function OverPages({ onBack, children }: PropsWithChildren<{ onBack: () => void }>) {
  return Platform.OS === 'ios' ? (
    <FullWindowOverlay>{children}</FullWindowOverlay>
  ) : (
    <Modal
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onBack}>
      {children}
    </Modal>
  );
}

type Props = {
  /** Where the box is on the page. It slides up from there and back. */
  from: number;
  /** The way back began. */
  isLeaving: boolean;
  /** It is back in its place. */
  onGone: () => void;
  onShrink: () => void;
  label: string;
  hint?: string;
  value: string;
  startAt: number;
  writes: Writes;
  capitalizes: boolean;
  corrects: boolean;
  gameId: string | null;
  onChange: (text: string, selection: Selection) => void;
  /** Opens the same words in Notepad mode. */
  onNotepad: (() => void) | null;
  /** One row above the words, such as where a note goes and Save. */
  row?: ReactNode;
};

/**
 * A large text box while it is written in: it covers the page but for a strip at the top, and ends at the
 * keyboard, or at the end of the screen while that is away. Only the arrow on top and a tap on the page behind
 * it bring it back down. Scrolling and selecting never do.
 */
export function WritingSheet({
  from,
  isLeaving,
  onGone,
  onShrink,
  label,
  hint,
  value,
  startAt,
  writes,
  capitalizes,
  corrects,
  gameId,
  onChange,
  onNotepad,
  row,
}: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keys = useKeyboardHeight();
  const targets = useTargets(gameId);
  const editor = useRef<Editor>(null);
  const [isTyping, setIsTyping] = useState(true);
  const [text, setText] = useState(value);
  const [cursor, setCursor] = useState<Selection>({
    start: startAt,
    end: startAt,
  });

  /** What was typed here comes back as `value`. Anything else is a change from outside, such as a cleared page. */
  const sent = useRef<string[]>([value]);
  useEffect(() => {
    if (sent.current.includes(value)) return;
    editor.current?.change(editBetween(sent.current.at(-1) ?? '', value));
    sent.current = [value];
  }, [value]);

  const top = Math.max(insets.top, minTop) + pageInSight;
  const start = Math.max(0, Math.min(from, height) - top);
  const down = useSharedValue(isMotionReduced() ? 0 : start);
  useLayoutEffect(() => {
    down.set(withTiming(0, { duration: slideMs, easing: Easing.out(Easing.cubic) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it comes up once
  }, []);
  useEffect(() => play(isLeaving ? 'away' : 'page'), [isLeaving]);
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  // It is over every page, so it can't stay when another one opens, such as from the widget.
  useFocusEffect(useCallback(() => () => gone.current(), []));
  useEffect(() => {
    if (!isLeaving) return;
    editor.current?.close();
    if (!isMotionReduced())
      down.set(
        withTiming(start, {
          duration: slideMs,
          easing: Easing.inOut(Easing.cubic),
        }),
      );
    const timer = setTimeout(() => gone.current(), isMotionReduced() ? 0 : slideMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it leaves once
  }, [isLeaving]);
  const pull = usePullDown(
    (by) => down.set(by),
    () => down.set(withTiming(0, { duration: 120 })),
    onShrink,
  );
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: down.get() }],
  }));

  return (
    <OverPages onBack={onShrink}>
      <View
        {...ownTouches}
        style={StyleSheet.absoluteFill}
        pointerEvents={isLeaving ? 'none' : 'auto'}
        onAccessibilityEscape={onShrink}>
        {/* The page behind it, and the strip with the clock on iPhone Duo. */}
        <Pressable accessible={false} testID="behind" style={StyleSheet.absoluteFill} onPress={onShrink} />
        <Animated.View
          style={[
            styles.sheet,
            {
              top,
              left: insets.left,
              right: insets.right,
              paddingBottom: keys,
            },
            slide,
          ]}>
          <InsideWindow value={true}>
            {/* It also goes down with a pull. */}
            <View {...pull}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to the page"
                accessibilityHint="What you typed stays"
                onPress={onShrink}
                hitSlop={{ top: 14, bottom: 4 }}
                style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}>
                <ShrinkIcon color={colors.textMuted} />
              </Pressable>
            </View>
            {row && (
              <HoldContext value={undefined}>
                <BackToWords value={() => editor.current?.focus()}>
                  <View style={[styles.row, styles.column]}>{row}</View>
                </BackToWords>
              </HoldContext>
            )}
            <View style={[styles.words, styles.column]}>
              <NoteEditor
                ref={editor}
                startText={value}
                startAt={Math.min(startAt, value.length)}
                label={label}
                hint={hint}
                isPlain={writes !== 'page'}
                capitalizes={capitalizes}
                corrects={corrects}
                onChange={(next, selection) => {
                  setCursor(selection);
                  setText(next);
                  if (next !== sent.current.at(-1)) sent.current = [...sent.current.slice(-50), next];
                  onChange(next, selection);
                }}
                onTick={(at) => {
                  const edit = editBetween(text, toggleTask(text, at));
                  editor.current?.change({ ...edit, selection: cursor });
                }}
                onStart={() => setIsTyping(true)}
                onEnd={() => setIsTyping(false)}
              />
            </View>
            <FormatBar
              editor={editor}
              text={text}
              selection={cursor}
              targets={targets ?? []}
              gameId={gameId ?? undefined}
              writes={writes}
              isTyping={isTyping}
              // Clear of the line at the end of the screen.
              bottom={keys > 0 ? 0 : insets.bottom}
              flip={
                onNotepad && {
                  icon: 'pad',
                  label: 'Open in Notepad',
                  hint: 'The same words, in Notepad mode',
                  onPress: onNotepad,
                }
              }
            />
          </InsideWindow>
        </Animated.View>
      </View>
    </OverPages>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    sheet: {
      position: 'absolute',
      bottom: 0,
      borderTopWidth: borderWidth,
      borderColor: theme.colors.mainLine,
      backgroundColor: theme.colors.box,
    },
    arrow: {
      alignSelf: 'center',
      width: 120,
      height: arrowHeight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: { opacity: 0.6 },
    column: {
      width: '100%',
      maxWidth: maxReadingWidth,
      alignSelf: 'center',
      paddingHorizontal: space.lg,
    },
    // What it opens lies over the words.
    row: { zIndex: 1, paddingBottom: space.md },
    words: { flex: 1 },
  });
