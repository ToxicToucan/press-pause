/** A page with a form, with Cancel and Save at the top. */

import { useIsFocused } from 'expo-router';
import { useRef, useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/basics/errors';
import { useShortcut } from '@/state/shortcuts';
import { space, useTheme } from '@/theme';
import { maxReadingWidth } from '@/theme/layout';

import { AboveKeyboard } from '@/components/writing/above-keyboard';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from './screen';

type TopProps = {
  title: string;
  /** Another word for it, where leaving keeps what was written. */
  cancel?: string;
  onCancel: () => void;
};

/** The way out of a page for writing, and which game it is about. */
export function FormTop({ title, cancel = 'Cancel', onCancel, children }: PropsWithChildren<TopProps>) {
  useShortcut('back', useIsFocused() ? onCancel : null);
  return (
    <View style={styles.top}>
      <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={12}>
        <AppText tone="link">{cancel}</AppText>
      </Pressable>
      <AppText variant="small" numberOfLines={1} style={styles.title}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

/** `why` says what is still missing before it can be saved. `disabled` is for while it saves. */
export type SaveProps = {
  problem: string | null;
  disabled: boolean;
  why?: string | false | null;
  onPress: () => void;
};

/**
 * A page for writing: a way out at the top, and room for the keyboard. Once it scrolls, Cancel and
 * `save` stay in a bar on top, so nobody has to look for them.
 */
export function FormScreen({
  title,
  cancel,
  onCancel,
  save,
  children,
}: PropsWithChildren<TopProps & { save?: SaveProps }>) {
  const isFocused = useIsFocused();
  useShortcut('save', isFocused && save && !save.disabled && !save.why ? save.onPress : null);
  const { colors } = useTheme();
  // The bar has no room for a line that is always there, so a tap brings it.
  const [asked, setAsked] = useState(false);
  return (
    <AboveKeyboard style={{ backgroundColor: colors.background }}>
      <Screen
        tabs={(pinned) =>
          pinned ? (
            <View style={styles.bar}>
              <FormTop title={title} cancel={cancel} onCancel={onCancel}>
                {save && (
                  <Button
                    label="Save"
                    small
                    disabled={save.disabled}
                    why={save.why}
                    onWhy={() => setAsked(true)}
                    onPress={save.onPress}
                  />
                )}
              </FormTop>
              <Problem text={save?.problem ?? (asked && save?.why ? save.why : null)} />
            </View>
          ) : (
            <FormTop title={title} cancel={cancel} onCancel={onCancel} />
          )
        }>
        {children}
      </Screen>
    </AboveKeyboard>
  );
}

/** Runs one save at a time and puts what went wrong into words. */
export function useSave(trouble = "That didn't save. What you typed is still here, so you can try again.") {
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
      setProblem(error instanceof ValidationError ? error.message : trouble);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return { saving, problem, run, clearProblem: () => setProblem(null) };
}

/** What went wrong, in red. VoiceOver reads it out as soon as it appears. */
export function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
      {text}
    </AppText>
  );
}

/** A second Save under a long form, so nobody scrolls back up for the first one. */
export function SaveBelow(props: SaveProps) {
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
  bar: {
    width: '100%',
    maxWidth: maxReadingWidth - space.lg * 2,
    alignSelf: 'center',
    gap: space.xs,
    paddingVertical: space.sm,
  },
});
