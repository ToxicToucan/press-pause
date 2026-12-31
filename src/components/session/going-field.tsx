/** Where are you going? Typed, or picked from the to-dos. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { sortEntries, type Entry } from '@/domain/journal/entry';
import type { GoingDetails } from '@/domain/sessions/going';
import { toWords } from '@/domain/writing/markdown';
import { buzz } from '@/state/haptics';
import { useEntries } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Field } from '@/components/writing/field';
import { usePickedFirst } from '@/components/ui/picked-first';

const shownAtFirst = 3;

/** To-dos that can be gone to, in the order of the journal. */
export const openTodosOf = (entries: Entry[]) => sortEntries(entries).todos;

type PickerProps = {
  todos: Entry[];
  picked: string | null;
  onPick: (id: string | null) => void;
};

/** One to-do or none. A second tap takes it back. */
export function GoingPicker({ todos, picked, onPick }: PickerProps) {
  const styles = useStyles(makeStyles);
  const pickedFirst = usePickedFirst(picked ? [picked] : []);
  const [showsAll, setShowsAll] = useState(false);
  const all = pickedFirst(todos);
  const shown = showsAll ? all : all.filter(({ id }, index) => index < shownAtFirst || id === picked);
  return (
    <View style={styles.list}>
      <View accessibilityRole="radiogroup" style={styles.list}>
        {shown.map(({ id, text }) => {
          const isPicked = id === picked;
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: isPicked }}
              aria-checked={isPicked}
              onPress={() => {
                buzz('pick');
                onPick(isPicked ? null : id);
              }}
              style={({ pressed }) => [styles.choice, isPicked && styles.picked, pressed && styles.pressed]}>
              <AppText tone={isPicked ? 'onSelected' : 'text'}>{toWords(text)}</AppText>
            </Pressable>
          );
        })}
      </View>
      {shown.length < all.length && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowsAll(true)}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <AppText tone="link">{`Show all ${all.length} to-dos`}</AppText>
        </Pressable>
      )}
    </View>
  );
}

type Props = {
  gameId: string;
  going: GoingDetails;
  /** Where they are going now, when leaving this empty keeps it. */
  now?: string;
  onChange: (going: GoingDetails) => void;
};

/** Where the player is going next, typed or one of their to-dos. Picking one empties the other. */
export function GoingField({ gameId, going, now, onChange }: Props) {
  const todos = openTodosOf(useEntries(gameId) ?? []);
  return (
    <>
      {now && <AppText variant="small">{`Now: ${now}. Leave this empty to keep it.`}</AppText>}
      <Field
        label="Type it"
        placeholder="Look around the mill"
        autoCorrect
        autoCapitalize="sentences"
        lines={2}
        value={going.text ?? ''}
        onChangeText={(text) => onChange({ text, todoId: null })}
      />
      {todos.length > 0 && (
        <>
          <AppText variant="small">Or pick a to-do</AppText>
          <GoingPicker
            todos={todos}
            picked={going.todoId}
            onPick={(todoId) => onChange({ text: null, todoId })}
          />
        </>
      )}
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    list: { gap: space.xs },
    choice: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
      borderWidth,
      borderColor: colors.panelLine,
    },
    picked: { borderColor: colors.accent, backgroundColor: colors.selected },
    more: { minHeight: 44, justifyContent: 'center' },
    pressed: { opacity: 0.6 },
  });
