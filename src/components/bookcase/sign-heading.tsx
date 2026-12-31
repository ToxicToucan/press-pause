/** The sign of a shelf, with its name and how many games are on it. */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { nextPose, posesOfShelf } from '@/domain/shelves/bookcase';
import type { Pose } from '@/domain/shelves/shelf';
import { borderWidth, keyDown, keyUp, smallKeyDepth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { MinimizeButton } from '@/components/page/window-buttons';
import { Sign, useWood } from './shelf-boards';

type Props = {
  mark: ReactNode;
  name: string;
  /** Null where counting says nothing. */
  count: number | null;
  sides: { paddingLeft: number; paddingRight: number };
  isClosed: boolean;
  /** Left out where there is nothing to open. */
  onToggle?: () => void;
  /** How everything on the shelf stands, and turning all of it. */
  poses?: Pose[];
  onTurn?: (to: Pose) => void;
  /** Another button in front of the others. */
  action?: { label: string; about: string; onPress: () => void };
};

/** The sign of a shelf, with the button that turns everything on it and the one that shuts it. */
export function SignHeading({
  mark,
  name,
  count,
  sides,
  isClosed,
  onToggle,
  poses = [],
  onTurn,
  action,
}: Props) {
  const wood = useWood();
  const { colors } = useTheme();
  // The button names what a tap would do, not how the shelf stands now.
  const to = nextPose(poses);
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: wood.wall, paddingLeft: sides.paddingLeft - 6, paddingRight: sides.paddingRight },
      ]}>
      <View pointerEvents="none" style={[styles.shade, { backgroundColor: wood.edge }]} />
      <View pointerEvents="none" style={[styles.edge, { backgroundColor: wood.edge }]} />
      <Sign
        mark={mark}
        name={name}
        count={count}
        label={count === null ? name : `${name}, ${count} ${count === 1 ? 'game' : 'games'}`}
      />
      {!isClosed && action && <Small label={action.label} about={action.about} onPress={action.onPress} />}
      {!isClosed && onTurn && count !== 0 && (
        <Small
          label={posesOfShelf[to]}
          about={`${posesOfShelf[to]} on ${name}`}
          hint="Turns every game on this shelf"
          onPress={() => onTurn(to)}
        />
      )}
      {onToggle && (
        <View style={styles.button}>
          <MinimizeButton
            glyph={isClosed ? 'open' : 'minimize'}
            label={isClosed ? `Open ${name}` : `Minimize ${name}`}
            ink={colors.onSurfaceRaised}
            fill={colors.surfaceRaised}
            onPress={onToggle}
          />
        </View>
      )}
    </View>
  );
}

/** Lower than other buttons, because the sign beside it should be seen first. Its room to tap isn't. */
function Small({
  label,
  about,
  hint,
  onPress,
}: {
  label: string;
  about: string;
  hint?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={about}
      accessibilityHint={hint}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      style={({ pressed }) => [
        styles.small,
        { borderColor: colors.line, backgroundColor: colors.surfaceRaised },
        keyUp(theme, smallKeyDepth),
        pressed && keyDown(theme, smallKeyDepth),
      ]}>
      <AppText variant="control" tone="onSurfaceRaised" maxFontSizeMultiplier={1.3} style={styles.word}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  small: { marginTop: 7, minHeight: 32, justifyContent: 'center', borderWidth, paddingHorizontal: 9 },
  word: { fontSize: 15 },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, height: 7, opacity: 0.4 },
  edge: { position: 'absolute', left: 0, right: 0, top: 0, height: 2 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingBottom: 6 },
  button: { marginHorizontal: -11, marginTop: 1 },
});
