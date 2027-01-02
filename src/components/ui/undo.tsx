/** The message at the bottom that says what happened and offers Undo. `useUndo` shows one from anywhere. */

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mainPages } from '@/config/main-tabs';
import { buzz } from '@/state/haptics';
import { useShortcut } from '@/state/shortcuts';
import { useRunningGame } from '@/state/records';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { maxReadingWidth, minTop, useLayout, useScreenInsets } from '@/theme/layout';
import { SpringIn, SwipeAway } from '@/components/touch/motion';
import { useSessionOnTabs } from '@/components/session/shown-session';
import { CloseMark } from '@/components/page/window-buttons';

import { AppText, InsideWindow } from './app-text';

type Undo = () => Promise<unknown>;
type Offer = { message: string; undo: Undo; label: string; open?: () => void; body?: ReactNode };
/**
 * `label` offers something other than Undo. `open` shows what the message is about, when it is tapped.
 * `body` is drawn in place of the message, which VoiceOver still reads.
 */
type More = {
  label?: string;
  open?: () => void;
  body?: ReactNode;
  /** Does it once more after Undo, with its message. Home has a Redo button for that. */
  again?: () => unknown;
  /** One that goes on with the last, such as a second tap that turns the same games, has the same key. */
  key?: string;
  /** Too small for a message. Home remembers it for its Undo button. */
  quiet?: boolean;
};
export type OfferUndo = (message: string, undo: Undo, more?: string | More) => void;

const UndoContext = createContext<OfferUndo>(() => undefined);
/** Around a page that remembers what is offered on it. */
export const HearsOffers = UndoContext.Provider;

/** How much of the page's end the message covers. The page gets that much longer, so it can scroll clear. */
const CoveredContext = createContext(0);
export const useMessageHeight = () => use(CoveredContext);

/**
 * The room under the last thing on a page: as much as at its sides. The line iOS draws at the bottom of the
 * screen is lower than that, so its safe area would only add blank space. A message does stand above it.
 */
export function usePageBottom() {
  const { bottom } = useScreenInsets();
  const covered = useMessageHeight();
  return space.lg + (covered > 0 ? bottom + covered : 0);
}

/**
 * Call it after a change is saved. The offer outlives the screen that made it. Text at the end is a label
 * that offers something other than Undo. Give `open` to every message that says where something went.
 */
export const useUndo = () => use(UndoContext);

const watching = new Set<() => void>();
/** Calls it right before something is taken back, while everything still is where it was. */
export function useBeforeUndo(look: () => void) {
  useEffect(() => {
    watching.add(look);
    return () => void watching.delete(look);
  }, [look]);
}

/** For a button of its own that takes something back. */
export function lookBeforeUndo() {
  for (const look of watching) look();
}

const RaiseContext = createContext<(height: number) => void>(() => undefined);

/** Keeps the message above a bar at the bottom of the page itself, which is this high. */
export function useRaisedUndo(height: number) {
  const raise = use(RaiseContext);
  useEffect(() => {
    raise(height);
    return () => raise(0);
  }, [raise, height]);
}

const AsideContext = createContext<(isAside: boolean) => void>(() => undefined);

/** Takes the message out of sight for a moment, such as while the bin is where it would be. It isn't lost. */
export function useHideMessage(isOn: boolean) {
  const set = use(AsideContext);
  useEffect(() => {
    if (!isOn) return;
    set(true);
    return () => set(false);
  }, [set, isOn]);
}

const shownFor = 6_000;
/** VoiceOver has to read it first, and then find the button. */
const shownForVoiceOver = 20_000;
const tabBarHeight = 64;
/** The bar of a session that is on. */
export const sessionBarHeight = 46;

/** `below` is something else that floats over the page. The offer goes above it. */
export function UndoProvider({ children, below }: PropsWithChildren<{ below?: ReactNode }>) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { rail, inClockStrip } = useLayout();
  const running = useRunningGame();
  const path = usePathname();
  const onTabs = useSessionOnTabs();
  const isTab = mainPages.includes(path);
  // Focus Mode has what gets tapped at the bottom.
  const isOnTop = path.endsWith('/focus');
  // Notepad mode has its own buttons where the tabs are, also on wide screens.
  const hasTabs = path === '/notepad' ? !inClockStrip : isTab && !rail;
  // The page of the game being played has no bar, and neither has Home while it shows that game.
  const hasBar = running && path !== `/game/${running.gameId}` && !(isTab && running.gameId === onTabs);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [height, setHeight] = useState(0);
  const [raised, setRaised] = useState(0);
  const [isAside, setIsAside] = useState(false);

  const show = useCallback((message: string, undo: Undo, more: string | More = {}) => {
    const { label = 'Undo', open, body, quiet } = typeof more === 'string' ? { label: more } : more;
    // The one before belongs to something older by now.
    if (quiet) return setOffer(null);
    setOffer({ message, undo, label, open, body });
    AccessibilityInfo.announceForAccessibility(
      `${message}. ${open ? `Open and ${label} are` : `${label} is`} available.`,
    );
  }, []);

  useEffect(() => {
    if (!offer) return;
    const close = () => setOffer(null);
    let timer = setTimeout(close, shownFor);
    let isOver = false;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (isOn) => {
        if (!isOn || isOver) return;
        clearTimeout(timer);
        timer = setTimeout(close, shownForVoiceOver);
      },
      () => undefined,
    );
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
  }, [offer]);

  async function undo({ undo: run, label }: Offer) {
    setOffer(null);
    if (label === 'Undo') lookBeforeUndo();
    try {
      await run();
    } catch {
      setOffer({ message: "That didn't work", undo: run, label });
    }
  }

  useShortcut('undo', offer?.label === 'Undo' ? () => void undo(offer) : null);

  return (
    <UndoContext value={show}>
      <CoveredContext value={offer ? height + space.sm : 0}>
        <RaiseContext value={setRaised}>
          <AsideContext value={setIsAside}>{children}</AsideContext>
        </RaiseContext>
      </CoveredContext>
      <View
        pointerEvents="box-none"
        style={[
          styles.place,
          {
            ...(isOnTop
              ? { top: Math.max(insets.top, minTop) }
              : {
                  bottom:
                    insets.bottom +
                    space.sm +
                    raised +
                    (hasTabs ? tabBarHeight : 0) +
                    (hasBar ? sessionBarHeight : 0),
                }),
            paddingLeft: insets.left + space.md,
            paddingRight: insets.right + space.md,
          },
        ]}>
        {offer && (
          <InsideWindow value={true}>
            <SwipeAway
              key={offer.message}
              onGone={() => setOffer(null)}
              style={[styles.swipe, isAside && styles.aside]}>
              <View style={styles.swipe} onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
                <SpringIn from="below" style={[styles.bar, offer.body ? styles.under : null]}>
                  {offer.body ? (
                    <View accessible accessibilityLabel={offer.message} style={styles.body}>
                      {offer.body}
                    </View>
                  ) : offer.open ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open: ${offer.message}`}
                      onPress={() => {
                        setOffer(null);
                        offer.open?.();
                      }}
                      style={({ pressed }) => [styles.message, styles.opens, pressed && styles.pressed]}>
                      <AppText tone="onSelected" numberOfLines={3} style={styles.words}>
                        {offer.message}
                      </AppText>
                      {/* The same sign as on every line that opens a page. */}
                      <AppText variant="control" tone="onSelected">
                        {'>'}
                      </AppText>
                    </Pressable>
                  ) : (
                    <AppText tone="onSelected" numberOfLines={3} style={styles.message}>
                      {offer.message}
                    </AppText>
                  )}
                  <View style={styles.buttons}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        buzz('tick');
                        undo(offer);
                      }}
                      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
                      <AppText variant="control" tone="onSelected" style={styles.underline}>
                        {offer.label}
                      </AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close this message"
                      onPress={() => setOffer(null)}
                      style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
                      <CloseMark color={colors.onSelected} />
                    </Pressable>
                  </View>
                </SpringIn>
              </View>
            </SwipeAway>
          </InsideWindow>
        )}
        {below}
      </View>
    </UndoContext>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    place: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: space.sm },
    swipe: { width: '100%', alignItems: 'center' },
    aside: { opacity: 0 },
    bar: {
      width: '100%',
      maxWidth: maxReadingWidth,
      flexDirection: 'row',
      // With large text the buttons go under the message, both together.
      flexWrap: 'wrap',
      alignItems: 'center',
      paddingLeft: space.md,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.selected,
    },
    message: { flexGrow: 1, flexShrink: 1, flexBasis: 110, paddingVertical: space.sm },
    // What is drawn takes the whole width, with the buttons under it.
    under: { justifyContent: 'flex-end' },
    body: { flexGrow: 1, flexBasis: '100%', paddingTop: space.md, paddingRight: space.md },
    opens: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
    words: { flexShrink: 1 },
    buttons: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
    button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space.md },
    close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    underline: { textDecorationLine: 'underline' },
    pressed: { opacity: 0.6 },
  });
