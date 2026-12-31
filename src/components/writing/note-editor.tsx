/**
 * The text box that shows bold and headings while typing. It is Swift code in modules/note-editor,
 * and a plain box where that is missing.
 */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type Ref,
  type RefObject,
} from 'react';
import {
  PixelRatio,
  StyleSheet,
  TextInput,
  View as Box,
  type NativeSyntheticEvent,
  type TextInputInstance,
  type ViewProps,
} from 'react-native';

import {
  applyEdit,
  editBetween,
  pressEnter,
  looksOf,
  startsSentence,
  type Edit,
  type Selection,
} from '@/domain/writing/markdown-edit';
import { useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { boldShift } from './markdown';

/** What the buttons over the keys need from the box. */
export type Editor = {
  /** Changes the text as if it was typed, so Undo takes it back. */
  change: (edit: Edit) => void;
  undo: () => void;
  /** Puts the keys away, and `onEnd` follows. */
  close: () => void;
  /** Takes the keys back from another box, with the cursor where it was. */
  focus: () => void;
};

type Props = {
  ref: Ref<Editor>;
  /** Read once. After that the box has the text. */
  startText: string;
  /** Where the cursor starts. */
  startAt: number;
  label: string;
  /** Shows every sign as it is typed, where it isn't Markdown. */
  isPlain?: boolean;
  /** Starts sentences with a capital. A code keeps its letters. */
  capitalizes?: boolean;
  /** Lets the iPhone correct words, as the box on the page does. */
  corrects?: boolean;
  /** Shown while there is nothing in it. */
  hint?: string;
  /** The keys came up, also when they were away for a while. */
  onStart?: () => void;
  /** Every letter, and every move of the cursor. */
  onChange: (text: string, selection: Selection) => void;
  /** A tap on the box of the line that starts there. */
  onTick: (from: number) => void;
  /** The keys went away. */
  onEnd: () => void;
};

type NativeEditor = {
  change: (from: number, to: number, text: string, start: number, end: number) => Promise<void>;
  undoTyping: () => Promise<void>;
  putKeysAway: () => Promise<void>;
  takeKeys: () => Promise<void>;
};

type Marks = { version: number; runs: number[] };

type NativeProps = ViewProps & {
  ref: RefObject<NativeEditor | null>;
  startText: string;
  startAt: number;
  label: string;
  capitalizes: boolean;
  corrects: boolean;
  look: object;
  marks: Marks;
  onWrite: (event: NativeSyntheticEvent<Selection & { text: string; version: number }>) => void;
  onSelect: (event: NativeSyntheticEvent<Selection & { version: number }>) => void;
  onTick: (event: NativeSyntheticEvent<{ from: number }>) => void;
  onStart: () => void;
  onEnd: () => void;
};

/** From modules/note-editor. Null where the app was built without it, such as Expo Go. */
const module = requireOptionalNativeModule<{ raiseKeys: (isDark: boolean, capitalizes: boolean) => void }>(
  'NoteEditor',
);
const Native: ComponentType<NativeProps> | null = module
  ? requireNativeView<NativeProps>('NoteEditor')
  : null;

/**
 * For a tap that is about to show a `NoteEditor`: the keys start coming up at once, or stay up when another box
 * has them, and the new one takes them over. When none does, they go away by themselves. It needs the words
 * before the cursor, or the keys would flash to capitals and back. A code has null, because it never gets any.
 */
export function useShowKeyboard() {
  const { dark } = useTheme();
  return (before: string | null) => module?.raiseKeys(dark, before !== null && startsSentence(before));
}

/** The theme in the words of modules/note-editor, with the phone's text size in it. */
function lookOf({ colors, type, boldFont, italicFont, dark }: Theme) {
  const scale = PixelRatio.getFontScale();
  return {
    font: type.body.fontFamily,
    italicFont,
    boldFont: boldFont ?? '',
    titleFont: type.cardTitle.fontFamily,
    size: type.body.fontSize * scale,
    lineHeight: type.body.lineHeight * scale,
    titleSize: type.cardTitle.fontSize * scale,
    titleLineHeight: type.cardTitle.lineHeight * scale,
    headingSize: type.label.fontSize * scale,
    headingLineHeight: type.label.lineHeight * scale,
    boldShift: boldShift * scale,
    text: colors.text,
    muted: colors.textMuted,
    link: colors.link,
    accent: colors.accent,
    onAccent: colors.onAccent,
    line: colors.line,
    box: colors.box,
    raised: colors.surfaceRaised,
    marked: colors.unresolved,
    onMarked: colors.onUnresolved,
    isDark: dark,
  };
}

/** Types Markdown and shows what it means at once, as in Obsidian: signs only show on the line being written. */
export function NoteEditor(props: Props) {
  return Native ? <LiveEditor {...props} View={Native} /> : <PlainEditor {...props} />;
}

/**
 * The editor of the phone, which is the app's own part in Swift. The text lives there while the player
 * types. This side only hears what changed and says which words are bold.
 */
function LiveEditor({
  ref,
  View,
  startText,
  startAt,
  label,
  isPlain,
  capitalizes = true,
  corrects = false,
  hint,
  ...on
}: Props & { View: ComponentType<NativeProps> }) {
  const theme = useTheme();
  const view = useRef<NativeEditor>(null);
  const look = useMemo(() => lookOf(theme), [theme]);
  // Read once, or typing would send the whole text back for every letter.
  const [start] = useState({ text: startText, at: startAt });
  const text = useRef(startText);
  const [isEmpty, setIsEmpty] = useState(!startText);
  const [marks, setMarks] = useState<Marks>(() => ({
    version: 0,
    runs: isPlain ? [] : looksOf(startText, { start: startAt, end: startAt }),
  }));
  useImperativeHandle(ref, () => ({
    change: ({ from, to, text: next, selection }) =>
      void view.current?.change(from, to, next, selection.start, selection.end),
    undo: () => void view.current?.undoTyping(),
    close: () => void view.current?.putKeysAway(),
    focus: () => void view.current?.takeKeys(),
  }));
  const update = (version: number, { start: from, end: to }: Selection) => {
    const selection = { start: from, end: to };
    setIsEmpty(!text.current);
    setMarks({ version, runs: isPlain ? [] : looksOf(text.current, selection) });
    on.onChange(text.current, selection);
  };
  const editor = (
    <View
      ref={view}
      style={styles.fill}
      startText={start.text}
      startAt={start.at}
      label={label}
      capitalizes={capitalizes}
      corrects={corrects}
      look={look}
      marks={marks}
      onWrite={({ nativeEvent }) => {
        text.current = nativeEvent.text;
        update(nativeEvent.version, nativeEvent);
      }}
      onSelect={({ nativeEvent }) => update(nativeEvent.version, nativeEvent)}
      onTick={({ nativeEvent }) => on.onTick(nativeEvent.from)}
      onStart={() => on.onStart?.()}
      onEnd={on.onEnd}
    />
  );
  return (
    <Box style={styles.fill}>
      {hint && isEmpty && (
        <AppText
          tone="textMuted"
          style={styles.hint}
          accessibilityElementsHidden
          importantForAccessibility="no">
          {hint}
        </AppText>
      )}
      {editor}
    </Box>
  );
}

/** How many steps Undo goes back here. The iPhone's own box has no such limit. */
const mostSteps = 200;

/** The same without the looks while typing, for Expo Go and the browser. */
function PlainEditor({
  ref,
  startText,
  startAt,
  label,
  capitalizes = true,
  corrects = false,
  hint,
  onChange,
  onStart,
  onEnd,
}: Props) {
  const { colors, dark, type } = useTheme();
  const box = useRef<TextInputInstance>(null);
  const [text, setText] = useState(startText);
  // The cursor can move in between a letter and the next drawing.
  const latest = useRef(startText);
  const [selection, setSelection] = useState<Selection>({ start: startAt, end: startAt });
  /** Set for one drawing, to put the cursor somewhere. After that it is the player's. */
  const [moved, setMoved] = useState<Selection | undefined>(selection);
  // The usual text box of the phone, for where the app's own isn't there, such as Expo Go. It has no undo
  // that knows Markdown, so this keeps the last steps.
  const before = useRef<{ text: string; selection: Selection }[]>([]);
  useEffect(() => {
    if (!moved) return;
    const next = setTimeout(() => setMoved(undefined));
    return () => clearTimeout(next);
  }, [moved]);

  const take = (next: string, at: Selection) => {
    latest.current = next;
    setText(next);
    setSelection(at);
    onChange(next, at);
  };
  const put = (next: string, at: Selection) => {
    take(next, at);
    setMoved(at);
  };
  const remember = () => {
    before.current = [...before.current.slice(1 - mostSteps), { text, selection }];
  };
  const change = (edit: Edit) => {
    remember();
    put(applyEdit(text, edit), edit.selection);
  };
  useImperativeHandle(ref, () => ({
    change,
    undo: () => {
      const last = before.current.pop();
      if (last) put(last.text, last.selection);
    },
    close: () => box.current?.blur(),
    focus: () => box.current?.focus(),
  }));
  return (
    <TextInput
      ref={box}
      autoFocus
      multiline
      accessibilityLabel={label}
      autoCapitalize={capitalizes ? 'sentences' : 'none'}
      autoCorrect={corrects}
      placeholder={hint}
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.accent}
      keyboardAppearance={dark ? 'dark' : 'light'}
      value={text}
      selection={moved}
      onChangeText={(next) => {
        const typed = editBetween(text, next);
        const onEnter = typed.text === '\n' && typed.from === typed.to ? pressEnter(text, typed.from) : null;
        if (onEnter) return change(onEnter);
        remember();
        take(next, typed.selection);
      }}
      onSelectionChange={({ nativeEvent }) => {
        setSelection(nativeEvent.selection);
        onChange(latest.current, nativeEvent.selection);
      }}
      onFocus={onStart}
      onBlur={onEnd}
      style={[styles.fill, styles.plain, type.body, { lineHeight: undefined, color: colors.text }]}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hint: { position: 'absolute', top: 0, left: 0, right: 0 },
  // The browser gives a box a line of its own around it.
  plain: { minWidth: 0, padding: 0, textAlignVertical: 'top', outlineWidth: 0 },
});
