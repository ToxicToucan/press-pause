import { useRef, useState, type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/errors';
import { space, useTheme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Screen } from './screen';

type TopProps = {
  title: string;
  /** Another word for it, where leaving keeps what was written. */
  cancel?: string;
  onCancel: () => void;
};

/** The way out of a page for writing, and which game it is about. */
export function FormTop({ title, cancel = 'Cancel', onCancel }: TopProps) {
  return (
    <View style={styles.top}>
      <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={12}>
        <AppText tone="link">{cancel}</AppText>
      </Pressable>
      <AppText variant="small" numberOfLines={1} style={styles.title}>
        {title}
      </AppText>
    </View>
  );
}

/** A page for writing: a way out at the top, and room for the keyboard. */
export function FormScreen({ title, cancel, onCancel, children }: PropsWithChildren<TopProps>) {
  const { colors } = useTheme();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <FormTop title={title} cancel={cancel} onCancel={onCancel} />
        {children}
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** Runs one save at a time and puts what went wrong into words. */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // State updates too late to stop a fast double tap, so a ref guards the save.
  const busy = useRef(false);

  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(
        error instanceof ValidationError
          ? error.message
          : "That didn't save. What you typed is still here, so you can try again.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return { saving, problem, run, clearProblem: () => setProblem(null) };
}

export function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
      {text}
    </AppText>
  );
}

/** A second Save under a long form, so nobody scrolls back up for the first one. */
export function SaveBelow(props: { problem: string | null; disabled: boolean; onPress: () => void }) {
  const { problem, ...button } = props;
  return (
    <>
      <Problem text={problem} />
      <Button {...button} label="Save" accessibilityLabel="Save, with these details" kind="outline" />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  title: { flex: 1, textAlign: 'right' },
});
