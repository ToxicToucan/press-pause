import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { nextPose, posesOfShelf } from '@/domain/bookcase';
import type { Pose } from '@/domain/shelf';
import { space, useTheme } from '@/theme';

import { Button } from '../button';
import { MinimizeButton } from '../window-buttons';
import { Sign, useWood } from './board';

type Props = {
  mark: ReactNode;
  name: string;
  count: number;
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
export function SignHeading({ mark, name, count, sides, isClosed, onToggle, poses = [], onTurn, action }: Props) {
  const wood = useWood();
  const { colors } = useTheme();
  const to = nextPose(poses);
  return (
    <View style={[styles.row, { backgroundColor: wood.wall, paddingLeft: sides.paddingLeft - 6, paddingRight: sides.paddingRight }]}>
      <Sign mark={mark} name={name} count={count} label={`${name}, ${count} ${count === 1 ? 'game' : 'games'}`} />
      <View style={styles.rest} />
      {!isClosed && action && (
        <Button label={action.label} accessibilityLabel={action.about} kind="quiet" small largest={1.3} onPress={action.onPress} />
      )}
      {!isClosed && onTurn && count > 0 && (
        <Button
          label={posesOfShelf[to]}
          accessibilityLabel={`${posesOfShelf[to]} on ${name}`}
          accessibilityHint="Turns every game on this shelf"
          kind="quiet"
          small
          largest={1.3}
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

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: 4 },
  rest: { flex: 1 },
  button: { marginHorizontal: -11 },
});
