/** What is known about one door on a map. */

import { Pressable, StyleSheet, View } from 'react-native';

import { doors, doorStates, stateOf, type DoorState, type Stamp } from '@/domain/maps/stamps';
import { buzz } from '@/state/haptics';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';

import { DoorIcon } from './door-icon';

type Props = {
  door: Stamp;
  problem: string | null;
  onState: (state: DoorState) => void;
  onNeeds: () => void;
  onClose: () => void;
};

/** How a door is, one tap away from being something else. */
export function DoorCard({ door, problem, onState, onNeeds, onClose }: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const now = stateOf(door);
  // Only a door that is shut can need something.
  const isShut = now === 'locked' || now === 'blocked';
  return (
    <Panel main label="Door">
      <View accessibilityRole="radiogroup" style={styles.states}>
        {doorStates.map((state) => (
          <Pressable
            key={state}
            accessibilityRole="radio"
            accessibilityLabel={doors[state]}
            accessibilityState={{ checked: state === now }}
            aria-checked={state === now}
            onPress={() => {
              buzz('tick');
              if (state !== now) onState(state);
            }}
            style={[styles.state, state === now && { backgroundColor: colors.selected }]}>
            <DoorIcon state={state} />
            <AppText
              variant="small"
              style={[styles.word, state === now && { color: colors.onSelected }]}
              numberOfLines={2}>
              {doors[state]}
            </AppText>
          </Pressable>
        ))}
      </View>
      {(isShut || (door.needs && now !== 'open')) && (
        <LinkRow
          label={door.needs ? `Needs ${door.needs}` : 'What does it need?'}
          about={door.needs ? undefined : 'Such as a key. It then shows under Come back to.'}
          onPress={onNeeds}
        />
      )}
      <Problem text={problem} />
      <Button label="Close" kind="quiet" small onPress={onClose} />
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    states: { flexDirection: 'row', borderWidth, borderColor: colors.line },
    state: {
      flex: 1,
      minHeight: 72,
      alignItems: 'center',
      gap: space.xs,
      paddingTop: space.sm,
      paddingHorizontal: 2,
    },
    word: { textAlign: 'center' },
  });
