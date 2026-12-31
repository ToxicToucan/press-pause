/** The steps of a to-do. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { placeId } from '@/domain/basics/boxes';
import type { Step } from '@/domain/journal/entry';
import { moveBy } from '@/domain/games/library';
import { toWords } from '@/domain/writing/markdown';
import { buzz } from '@/state/haptics';
import { useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { ArrangeSlot } from '@/components/touch/arrange';
import { Check } from '@/components/ui/check-row';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { useReorderLines } from '@/components/page/page-scroll';

type Props = {
  steps: Step[];
  onStep: (step: Step) => void;
  onOrder: (order: string[], moved: Step) => void;
  onRemove: (step: Step) => void;
  /** Opens the to-do they belong to. */
  onOpen: () => void;
};

/** The steps of a to-do, to tick off. Holding one lets it be dragged, or opens its menu. */
export function StepList({ steps, onStep, onOrder, onRemove, onOpen }: Props) {
  const { colors } = useTheme();
  const [held, setHeld] = useState<Step | null>(null);
  const order = steps.map(({ id }) => id);
  // Dragging, the menu and VoiceOver all end here.
  const save = (step: Step, next: string[]) => {
    if (next.join() === order.join()) return false;
    onOrder(next, step);
    return true;
  };
  const stepOf = (id: string) => steps.find((step) => step.id === id)!;
  const arranger = useReorderLines(
    order.join(),
    (id, spot) => save(stepOf(id), placeId(order, id, spot)),
    (id) => ({ label: 'Delete', onDrop: () => onRemove(stepOf(id)) }),
  );
  const movesOf = (step: Step): MenuItem[] => {
    const index = order.indexOf(step.id);
    return [
      ...(index > 0 ? [{ label: 'Move up', onPress: () => save(step, moveBy(order, step.id, -1)) }] : []),
      ...(index < order.length - 1
        ? [{ label: 'Move down', onPress: () => save(step, moveBy(order, step.id, 1)) }]
        : []),
    ];
  };
  return (
    <View>
      {steps.map((step) => {
        const lift = () => {
          buzz('hold');
          arranger.lift(step.id, () => setHeld(step));
        };
        return (
          <ArrangeSlot key={step.id} id={step.id} arranger={arranger}>
            <Pressable
              accessible={false}
              onLongPress={lift}
              style={[styles.step, arranger.heldId === step.id && { backgroundColor: colors.surface }]}>
              <Check
                done={Boolean(step.doneAt)}
                label={`Finished: ${toWords(step.text)}`}
                actions={[...movesOf(step), { label: 'Delete', onPress: () => onRemove(step) }]}
                onPress={() => onStep(step)}
                onHold={lift}
              />
              <AppText
                tone={step.doneAt ? 'textMuted' : 'text'}
                style={[styles.text, Boolean(step.doneAt) && styles.done]}>
                {`${toWords(step.text)}${step.optional ? ' (optional)' : ''}`}
              </AppText>
            </Pressable>
          </ArrangeSlot>
        );
      })}
      {held && (
        <Menu
          title="Step"
          onClose={() => setHeld(null)}
          items={[
            ...movesOf(held),
            { label: 'Edit', onPress: onOpen },
            { label: 'Delete', onPress: () => onRemove(held) },
          ]}>
          <AppText numberOfLines={3}>{held.text}</AppText>
        </Menu>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row' },
  text: { flex: 1, paddingVertical: 12 },
  done: { textDecorationLine: 'line-through' },
});
