/** Picks how a game's page is set up. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Genre } from '@/domain/games/game';
import type { LayoutChoice } from '@/domain/games/layouts';
import type { Section } from '@/domain/games/sections';
import { startsWith, tabs } from '@/domain/games/tabs';
import { buzz } from '@/state/haptics';
import { borderWidth, keyDepth, keyDown, keyUp, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Glyph } from '@/components/journal/write-choice';

import { LayoutPicture } from './layout-picture';

type Props = {
  choices: readonly LayoutChoice[];
  /** The arrangement for every game, which one of them may follow. */
  shared: readonly Section[];
  genre: Genre | null;
  /** The ID of the one that is on. Null when the player changed it since. */
  picked: string | null;
  onPick: (layout: LayoutChoice) => void;
  /** Deletes one the player made. */
  onRemove?: (layout: LayoutChoice) => void;
};

/** Simple and Full, with the others behind a button. One that is on always shows. */
export function LayoutChoices({ choices, picked, onPick, onRemove, ...rest }: Props) {
  const [showAll, setShowAll] = useState(false);
  const shown = choices.filter(({ id, isFirst }) => showAll || isFirst || id === picked);
  return (
    <View style={styles.list}>
      <View accessibilityRole="radiogroup" style={styles.list}>
        {shown.map((layout) => (
          <View key={layout.id} style={styles.line}>
            <Choice
              {...rest}
              layout={layout}
              selected={layout.id === picked}
              onPress={() => onPick(layout)}
            />
            {layout.isOwn && onRemove && (
              <Button
                label="X"
                kind="quiet"
                small
                accessibilityLabel={`Delete the ${layout.name} layout`}
                onPress={() => onRemove(layout)}
              />
            )}
          </View>
        ))}
      </View>
      {shown.length < choices.length && (
        <Button label="More layouts" kind="quiet" onPress={() => setShowAll(true)} />
      )}
    </View>
  );
}

/** One layout, with its small picture. */
function Choice({
  layout,
  shared,
  genre,
  selected,
  onPress,
}: Pick<Props, 'shared' | 'genre'> & {
  layout: LayoutChoice;
  selected: boolean;
  onPress: () => void;
}) {
  const look = useStyles(makeStyles);
  const { colors } = useTheme();
  const tone = selected ? 'onSelected' : 'onSurfaceRaised';
  // The tabs such a game would start with. They depend on the genre too, so the picture changes with it.
  const starting = startsWith(genre, layout.startingTabs);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={`${layout.name}, ${layout.about}`}
      accessibilityHint={`Tabs: ${starting.map((id) => tabs[id]).join(', ')}`}
      onPress={() => {
        buzz('pick');
        onPress();
      }}
      style={({ pressed }) => [look.choice, selected && look.selected, pressed && look.pressed]}>
      <LayoutPicture layout={layout} shared={shared} />
      <View style={styles.words}>
        <AppText variant="control" tone={tone}>
          {layout.name}
        </AppText>
        <AppText variant="small" tone={tone}>
          {layout.about}
        </AppText>
        <View style={styles.tabs}>
          {(['journal', ...starting] as const).map((id) => (
            <Glyph key={id} name={id} size={16.5} color={colors[tone]} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1, gap: 2 },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    paddingTop: space.xs,
  },
});

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    choice: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.sm,
      borderWidth,
      backgroundColor: theme.colors.surfaceRaised,
      ...keyUp(theme, keyDepth),
    },
    selected: { backgroundColor: theme.colors.selected },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 2 }, { translateY: 2 }],
      ...keyDown(theme, keyDepth),
    },
  });
