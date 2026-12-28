import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { buzz } from '@/state/feel';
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

import { AppText } from './app-text';
import { Button } from './button';
import { SlidingText } from './sliding-text';

export type RowPick = {
  /** What it decides, for VoiceOver. */
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onPick: (id: string) => void;
};

/** With more, the name of the game would have no room left. The lists and the page show all of it larger. */
const largest = 1.3;

type Props = {
  /** The game, where it can't change. */
  title?: string;
  picks: RowPick[];
  save: { disabled: boolean; onPress: () => void };
};

/**
 * The row over the words of a text box that covers the page: where they go, and Save. A list opens over the
 * words and not as a window of its own, so the keyboard stays.
 */
export function WritingRow({ title, picks, save }: Props) {
  const styles = useStyles(makeStyles);
  const [openLabel, setOpenLabel] = useState<string | null>(null);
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
          onPress={() => setOpenLabel(pick === open ? null : pick.label)}
        />
      ))}
      <View style={styles.save}>
        <Button label="Save" small largest={largest} disabled={save.disabled} onPress={save.onPress} />
      </View>
      {open && (
        <View style={styles.list}>
          <ScrollView accessibilityRole="radiogroup" bounces={false} keyboardShouldPersistTaps="always">
            {open.options.map(({ id, label }) => {
              const isPicked = id === open.value;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: isPicked }}
                  aria-checked={isPicked}
                  onPress={() => {
                    setOpenLabel(null);
                    if (isPicked) return;
                    buzz('pick');
                    open.onPick(id);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    isPicked && styles.picked,
                    pressed && styles.pressed,
                  ]}>
                  <AppText tone={isPicked ? 'onSelected' : 'text'}>{label}</AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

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
    option: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
    },
    picked: { backgroundColor: theme.colors.selected },
    pressed: { opacity: 0.8 },
  });
