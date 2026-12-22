import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ValidationError } from '@/domain/errors';
import { useJournal } from '@/state/journal-provider';
import { colors, fonts, radius, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function AddGameScreen() {
  const { games } = useJournal();
  const [title, setTitle] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // State updates too late to stop a fast double tap, so a ref guards the save.
  const busy = useRef(false);

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      const game = await games.add({ title });
      router.replace({ pathname: '/game/[id]', params: { id: game.id } });
    } catch (error) {
      setProblem(
        error instanceof ValidationError
          ? error.message
          : "That didn't save. Your title is still here, so you can try again.",
      );
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Pressable accessibilityRole="button" onPress={close} hitSlop={12} style={styles.cancel}>
          <AppText tone="accent">Cancel</AppText>
        </Pressable>
        <AppText variant="display">Add a game</AppText>
        <View style={styles.field}>
          <TextInput
            accessibilityLabel="Game title"
            autoFocus
            autoCapitalize="words"
            autoCorrect={false}
            placeholder="Title"
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            keyboardAppearance="dark"
            returnKeyType="done"
            submitBehavior="submit"
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              setProblem(null);
            }}
            onSubmitEditing={save}
            style={styles.input}
          />
          <AppText variant="caption" tone={problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
            {problem ?? 'Call it whatever you like. Nothing else is needed.'}
          </AppText>
        </View>
        <Button label={saving ? 'Saving' : 'Save'} disabled={saving || !title.trim()} onPress={save} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  cancel: { alignSelf: 'flex-start' },
  field: { gap: space.sm },
  input: {
    minHeight: 60,
    paddingHorizontal: space.md,
    paddingVertical: space.md - 2,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
  },
});
