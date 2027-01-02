/** A note written on the back of a box. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { blankEntry, withoutHiddenText } from '@/domain/journal/entry';
import { toWords } from '@/domain/writing/markdown';
import { fileAs } from '@/domain/writing/memo';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useEntries } from '@/state/records';
import { play } from '@/state/sounds';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { useUndo } from '@/components/ui/undo';
import { openRead } from '@/components/journal/game-routes';

type Props = {
  gameId: string;
  /** A note that is in sight already. */
  besides?: string;
  /** Lies over the back, ready to type in. */
  isOver?: boolean;
  onDone?: () => void;
};

/** The newest notes on the back of a box, and a line to write another. It is saved as from Quick add. */
export function QuickNote({ gameId, besides, isOver, onDone }: Props) {
  const { entries } = useJournal();
  const all = useEntries(gameId);
  const draft = useDraft<string>(`box/${gameId}`);
  const offer = useUndo();
  const { colors } = useTheme();
  const { saving, problem, run, clearProblem } = useSave();
  const [typed, setTyped] = useState<string>();
  // What was typed now, or else what was left here last time.
  const text = typed ?? draft.saved ?? '';
  // The two newest notes are above the field, so the player sees where they were.
  const newest = withoutHiddenText(all ?? [])
    .filter(({ id, kind, parentId }) => kind !== 'todo' && !parentId && id !== besides)
    .sort((one, other) => (one.createdAt < other.createdAt ? 1 : -1))
    .slice(0, 2);
  const write = (next: string) => {
    setTyped(next);
    clearProblem();
    draft.keep(next);
  };
  const save = () =>
    run(async () => {
      const words = text.trim();
      if (!words) return;
      const { id } = await draft.save((key) =>
        entries.add({ ...blankEntry, ...fileAs('note', []), gameId, text: words }, key),
      );
      setTyped('');
      play('file');
      offer('Note saved', () => entries.remove(id), { open: () => openRead({ id: gameId, entry: id }) });
      onDone?.();
    });
  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <AppText variant="label" accessibilityRole="header">
        Quick note
      </AppText>
      {newest.map((entry) => (
        <Pressable
          key={entry.id}
          accessibilityRole="button"
          accessibilityHint="Opens the note"
          hitSlop={4}
          onPress={() => openRead({ id: gameId, entry: entry.id })}
          style={({ pressed }) => pressed && styles.pressed}>
          <AppText numberOfLines={isOver ? 2 : 1}>{toWords(entry.text)}</AppText>
        </Pressable>
      ))}
      <View style={styles.line}>
        <View style={styles.field}>
          <Field
            label="Quick note"
            hideLabel
            placeholder="Type a note"
            autoCorrect
            autoCapitalize="sentences"
            autoFocus={isOver}
            value={text}
            onChangeText={write}
            onSubmitEditing={() => void save()}
          />
        </View>
        <Button
          label="Save"
          kind="quiet"
          small
          disabled={saving}
          why={!text.trim() && 'Write something first.'}
          onPress={() => void save()}
        />
      </View>
      <Problem text={problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth, padding: 10, gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  field: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
});
