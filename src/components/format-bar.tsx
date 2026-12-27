import { useRef, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  applyAction,
  editBetween,
  finishLink,
  linkBeingTyped,
  type EditAction,
  type Selection,
} from '@/domain/markdown-edit';
import { suggest, type Target } from '@/domain/notepad';
import { canDictate } from '@/state/dictation';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';
import { RiseWithKeys } from './feel';
import { DoneIcon, MicIcon } from './mic-icon';
import type { Editor } from './note-editor';
import { TabGlyph } from './tab-box';
import { useDictation } from './use-dictation';

type Props = {
  editor: RefObject<Editor | null>;
  /** What is in the box now, and where the cursor is. */
  text: string;
  selection: Selection;
  /** What a link can go to. */
  targets: Target[];
  gameId?: string;
};

/** What the buttons put around the words. */
const signs: Record<Exclude<EditAction, 'task' | 'bullet'>, [sign: string, label: string]> = {
  heading: ['H', 'Heading'],
  bold: ['B', 'Bold'],
  link: ['[[ ]]', 'Link to something in this game'],
};

/**
 * The buttons over the keys. The microphone is at the left and the checkmark at the right, as in every text
 * box, and both stay while the rest scrolls. While a link is typed, what it can go to is above them.
 */
export function FormatBar({ editor, text, selection, targets, gameId }: Props) {
  const styles = useStyles(makeStyles);
  const act = (action: EditAction) => editor.current?.change(applyAction(text, selection, action));
  // Spoken words come faster than the box answers, so each change starts from the one before it.
  const asked = useRef(text);
  const dictation = useDictation({
    value: text,
    onChange: (next) => {
      editor.current?.change(editBetween(asked.current, next));
      asked.current = next;
    },
    oneLine: false,
    gameId,
  });
  const isOn = dictation.state !== 'off';
  const talk = () => {
    asked.current = text;
    dictation.onCursor(selection);
    dictation.toggle();
  };
  const link = linkBeingTyped(text, selection);
  const found = link ? suggest(targets, link.typed) : [];
  const button = (action: keyof typeof signs) => (
    <Key label={signs[action][1]} onPress={() => act(action)}>
      {(color) => (
        <AppText variant="control" maxFontSizeMultiplier={1.4} style={{ color }}>
          {signs[action][0]}
        </AppText>
      )}
    </Key>
  );
  const icon = (label: string, name: 'box' | 'list' | 'undo', onPress: () => void) => (
    <Key label={label} onPress={onPress}>
      {(color) => <TabGlyph name={name} color={color} />}
    </Key>
  );
  return (
    <View>
      {link && found.length > 0 && (
        <View style={styles.found}>
          {found.map((target) => (
            <Pressable
              key={target.id}
              accessibilityRole="button"
              accessibilityLabel={`Link to ${target.name}, ${target.about}`}
              onPress={() => editor.current?.change(finishLink(link, target.name))}
              style={({ pressed }) => [styles.target, pressed && styles.pressed]}>
              <AppText numberOfLines={1} style={styles.name}>
                {target.name}
              </AppText>
              <AppText variant="small" style={styles.about}>
                {target.about}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
      {dictation.problem && (
        <View style={styles.problem}>
          <AppText variant="small" accessibilityLiveRegion="polite">
            {dictation.problem}
          </AppText>
        </View>
      )}
      <View style={styles.bar}>
        {canDictate && (
          <Key label={isOn ? 'Stop listening' : 'Talk instead of typing'} isOn={isOn} onPress={talk}>
            {(color) => <MicIcon on={isOn} color={color} />}
          </Key>
        )}
        {/* A tap here must not put the keys away. */}
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.keys}>
          {button('heading')}
          {button('bold')}
          {icon('Box to tick', 'box', () => act('task'))}
          {icon('List', 'list', () => act('bullet'))}
          {button('link')}
          {icon('Undo', 'undo', () => editor.current?.undo())}
        </ScrollView>
        <RiseWithKeys>
          <Key label="Close the keyboard" hint="What you typed stays" onPress={() => editor.current?.close()}>
            {(color) => <DoneIcon color={color} />}
          </Key>
        </RiseWithKeys>
      </View>
    </View>
  );
}

type KeyProps = {
  label: string;
  hint?: string;
  isOn?: boolean;
  onPress: () => void;
  children: (color: string) => ReactNode;
};

function Key({ label, hint, isOn, onPress, children }: KeyProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.key, isOn && styles.on, pressed && styles.pressed]}>
      {children(isOn ? colors.onAccent : colors.onSurfaceRaised)}
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    found: {
      borderTopWidth: borderWidth,
      borderColor: theme.colors.panelLine,
      backgroundColor: theme.colors.surface,
    },
    target: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
    },
    name: { flexShrink: 1, flexGrow: 1 },
    about: { flexShrink: 0 },
    problem: {
      padding: space.md,
      borderTopWidth: borderWidth,
      borderColor: theme.colors.panelLine,
      backgroundColor: theme.colors.surface,
    },
    bar: {
      flexDirection: 'row',
      borderTopWidth: borderWidth,
      borderColor: theme.colors.panelLine,
      backgroundColor: theme.colors.surfaceRaised,
    },
    keys: { flexGrow: 1, alignItems: 'center' },
    // All of them fit beside each other on a closed iPhone Duo.
    key: { minWidth: 42, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    on: { backgroundColor: theme.colors.accent },
    pressed: { opacity: 0.6 },
  });
