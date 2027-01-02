/** The row on top of a large text box: the game, the kind and Save. */

import { createContext, use, useDeferredValue, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { buzz } from '@/state/haptics';
import {
  borderWidth,
  edges,
  keyDepth,
  keyDown,
  keyUp,
  space,
  useStyles,
  useTheme,
  type Theme,
} from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { PageScroll } from '@/components/page/page-scroll';
import { SlidingText } from '@/components/ui/sliding-text';
import { useShowMore } from '@/components/ui/use-show-more';

import { Field } from './field';

type RowPick = {
  /** What it decides, for VoiceOver. */
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onPick: (id: string) => void;
  /** For a long list: a box on top of it to find something in. */
  find?: {
    label: string;
    /** Says that nothing was found. */
    nothing: string;
    search: (typed: string) => RowPick['options'];
  };
};

/** Gives the keys back to the words under the row. */
export const BackToWords = createContext<() => void>(() => undefined);

/** More rows than this at once would make the list slow to open. */
const shownAtFirst = 20;

/** With more, the name of the game would have no room left. The lists and the page show all of it larger. */
const largest = 1.3;

type Props = {
  /** The game, where it can't change. */
  title?: string;
  picks: RowPick[];
  save: { disabled: boolean; why?: string | false | null; onPress: () => void };
};

/**
 * The row over the words of a text box that covers the page: where they go, and Save. A list opens over the
 * words and not as a window of its own, so the keyboard stays.
 */
export function WritingRow({ title, picks, save }: Props) {
  const styles = useStyles(makeStyles);
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const backToWords = use(BackToWords);
  const isFinding = useRef(false);
  const close = () => {
    // The keys go from one box to the other, so they stay up.
    if (isFinding.current) backToWords();
    isFinding.current = false;
    setOpenLabel(null);
  };
  const [asked, setAsked] = useState(false);
  const open = picks.find(({ label }) => label === openLabel);
  return (
    <View style={styles.row}>
      {title && (
        <SlidingText variant="small" maxFontSizeMultiplier={largest} style={styles.title}>
          {title}
        </SlidingText>
      )}
      {picks.map((pick, at) => (
        <PickButton
          key={pick.label}
          {...pick}
          isOpen={pick === open}
          // The game has the longer name.
          grows={at === 0 && !title}
          onPress={() => {
            close();
            if (pick !== open) setOpenLabel(pick.label);
          }}
        />
      ))}
      <View style={styles.save}>
        <Button
          label="Save"
          small
          largest={largest}
          disabled={save.disabled}
          why={save.why}
          onWhy={() => {
            close();
            setAsked(true);
          }}
          onPress={save.onPress}
        />
      </View>
      {asked && save.why && !open && (
        <View pointerEvents="none" style={styles.list}>
          <View style={styles.option}>
            <AppText variant="small" accessibilityLiveRegion="polite">
              {save.why}
            </AppText>
          </View>
        </View>
      )}
      {open && (
        <PickList
          key={open.label}
          {...open}
          onFinding={() => {
            isFinding.current = true;
          }}
          onDone={close}
        />
      )}
    </View>
  );
}

/** The list over the keyboard to pick from, such as which game a note is for. */
function PickList({
  value,
  options,
  onPick,
  find,
  onFinding,
  onDone,
}: RowPick & {
  /** The keys went from the words to the box of this list. */ onFinding: () => void;
  onDone: () => void;
}) {
  const styles = useStyles(makeStyles);
  const [typed, setTyped] = useState('');
  const words = useDeferredValue(typed);
  // The keys were up for the words already, so they cover nothing new.
  const [startsTyping] = useState(() => Keyboard.isVisible());
  const more = useShowMore(find ? shownAtFirst : Infinity);
  const { shown, moreLabel, showMore } = more(find && words.trim() ? find.search(words) : options);
  return (
    <View style={styles.list}>
      {find && (
        // The page behind the words stays where it is.
        <PageScroll value={null}>
          <Field
            label={find.label}
            hideLabel
            placeholder={find.label}
            autoFocus={startsTyping}
            returnKeyType="search"
            clearButtonMode="always"
            value={typed}
            onChangeText={setTyped}
            onFocus={onFinding}
          />
        </PageScroll>
      )}
      <ScrollView
        accessibilityRole="radiogroup"
        bounces={false}
        keyboardShouldPersistTaps="always"
        style={styles.options}>
        {find && shown.length === 0 && (
          <View style={styles.option}>
            <AppText variant="small" accessibilityLiveRegion="polite">
              {find.nothing}
            </AppText>
          </View>
        )}
        {shown.map(({ id, label }) => {
          const isPicked = id === value;
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: isPicked }}
              aria-checked={isPicked}
              onPress={() => {
                onDone();
                if (isPicked) return;
                buzz('pick');
                onPick(id);
              }}
              style={({ pressed }) => [styles.option, isPicked && styles.picked, pressed && styles.pressed]}>
              <AppText tone={isPicked ? 'onSelected' : 'text'}>{label}</AppText>
            </Pressable>
          );
        })}
        {moreLabel && (
          <Pressable accessibilityRole="button" onPress={showMore} style={styles.option}>
            <AppText tone="link">{moreLabel}</AppText>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

/** The button that opens such a list, with what is picked now on it. */
function PickButton({
  label,
  value,
  options,
  isOpen,
  grows,
  onPress,
}: RowPick & {
  isOpen: boolean;
  grows: boolean;
  onPress: () => void;
}): ReactNode {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const now = options.find(({ id }) => id === value)?.label ?? '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${now}`}
      accessibilityHint="Opens a list to pick from"
      accessibilityState={{ expanded: isOpen }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        grows && styles.grows,
        isOpen && styles.picked,
        pressed && styles.down,
      ]}>
      <SlidingText
        variant="small"
        maxFontSizeMultiplier={largest}
        tone={isOpen ? 'onSelected' : 'onSurfaceRaised'}
        style={[styles.value, grows && styles.grownValue]}>
        {now}
      </SlidingText>
      <Svg width={14} height={8} viewBox="0 0 7 4">
        <Path
          d="M0 0h7v1H6v1H5v1H4v1H3V3H2V2H1V1H0z"
          fill={isOpen ? colors.onSelected : colors.onSurfaceRaised}
        />
      </Svg>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    title: { flex: 1 },
    button: {
      flexShrink: 0,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: 10,
      borderWidth,
      ...keyUp(theme, keyDepth),
      backgroundColor: theme.colors.surfaceRaised,
    },
    // The other keeps its whole name.
    grows: { flexGrow: 1, flexShrink: 1 },
    value: { flexShrink: 1 },
    grownValue: { flexGrow: 1 },
    down: { opacity: 0.8, ...keyDown(theme, keyDepth) },
    // In the same place, with or without anything to pick.
    save: { marginLeft: 'auto' },
    list: {
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      // A few rows, and the rest scrolls, so it ends above the keyboard.
      maxHeight: 200,
      borderWidth,
      ...edges(theme, 'raised', theme.colors.mainLine),
      backgroundColor: theme.colors.surface,
    },
    options: { flexShrink: 1 },
    option: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
    },
    picked: { backgroundColor: theme.colors.selected },
    pressed: { opacity: 0.8 },
  });
