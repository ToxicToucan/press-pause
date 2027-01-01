/**
 * The text box used everywhere, with its name above and a microphone inside. A large one opens over
 * the page.
 */

import { useLocalSearchParams } from 'expo-router';
import { use, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, TextInput, View, type ViewInstance } from 'react-native';

import { isDesktop } from '@/config/desktop';
import type { Selection } from '@/domain/writing/markdown-edit';
import { isAndroid } from '@/config/phone';
import { pageKey, type PageRef } from '@/domain/writing/notepad';
import { canDictate } from '@/state/dictation';
import { holdPage } from '@/state/pages-being-written';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { RiseWithKeyboard } from '@/components/touch/motion';
import { lendTextBox, returnTextBox, type LentBox } from '@/components/notepad/lent-text-box';
import { openNotepad } from '@/components/notepad/open-state';
import { ContentContext, useContent } from '@/components/page/page-end';
import { rectOf } from '@/components/ui/rect';
import { TabGlyph } from '@/components/tabs/tab-box';

import { useAboveKeyboard } from './above-keyboard';
import type { Writes } from './format-bar';
import { DownIcon, MicIcon } from './mic-icon';
import { useShowKeyboard } from './note-editor';
import { HearingDownload } from './hearing-pack';
import { useDictation } from './use-dictation';
import { WritingSheet } from './writing-sheet';

type Props = Omit<ComponentProps<typeof TextInput>, 'style'> & {
  label: string;
  hideLabel?: boolean;
  large?: boolean;
  lines?: number;
  /** Takes what room is left in a window that reaches the end of its page. `lines` is the least. */
  fills?: boolean;
  /** False for a box where talking makes no sense. Numbers and links never have a microphone. */
  mic?: boolean;
  /** Starts listening as soon as the box appears. */
  talk?: boolean;
  /** The game it is about, on pages that aren't a game's own. */
  gameId?: string;
  /** A line under a small box that answers what is typed, so it stays above the keys together with the box. */
  note?: string;
  /** It narrows down the list under it. The first of that stays above the keys too, and iOS shows an X to empty it. */
  finds?: boolean;
} & Pick<PageProps, 'writes' | 'page' | 'savesItself' | 'row'>;

/** Large boxes slide up and cover the page while they are written in. Small ones are typed in where they are. */
const isPage = ({ lines, fills }: Pick<Props, 'lines' | 'fills'>) =>
  lines !== undefined && (fills === true || lines >= 5);

/** A box to type or talk in. */
export function Field({ mic = true, fills, writes, page, savesItself, row, ...props }: Props) {
  const { keyboardType = 'default' } = props;
  if (isPage({ lines: props.lines, fills })) {
    return <PageField {...props} {...{ mic, fills, writes, page, savesItself, row }} />;
  }
  return canDictate && mic && keyboardType === 'default' ? <TalkField {...props} /> : <Box {...props} />;
}

/** The buttons of a text box are this wide, and at least this tall. */
const buttonSize = 46;

type TalkProps = Pick<Props, 'label' | 'lines' | 'value' | 'onChangeText' | 'talk' | 'gameId'>;

/** The microphone of a box, and what it says under it. */
function useTalk({ label, lines, value = '', onChangeText, talk, gameId }: TalkProps) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const dictation = useDictation({
    value,
    onChange: onChangeText,
    oneLine: !lines,
    atOnce: talk,
    gameId,
  });
  const on = dictation.state !== 'off';
  return {
    dictation,
    mic: (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={on ? 'Stop listening' : `Talk instead of typing: ${label}`}
        onPress={dictation.toggle}
        style={({ pressed }) => [styles.button, on && styles.micOn, pressed && styles.pressed]}>
        <MicIcon on={on} color={on ? colors.onAccent : colors.onSurfaceRaised} />
      </Pressable>
    ),
    below: dictation.asks ? (
      <HearingDownload />
    ) : (
      (on || dictation.problem) && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          {dictation.problem ??
            (dictation.state === 'listening' ? 'Listening. Tap the square when you’re done.' : 'One moment')}
        </AppText>
      )
    ),
  };
}

/** A field with a microphone. What is said goes in where the cursor is. */
function TalkField(props: BoxProps & TalkProps) {
  const { talk: _, gameId: __, ...box } = props;
  const { dictation, mic, below } = useTalk(props);
  return (
    <Box
      {...box}
      onChangeText={(text) => {
        dictation.onTyped();
        props.onChangeText?.(text);
      }}
      onSelectionChange={(event) => {
        dictation.onCursor(event.nativeEvent.selection);
        props.onSelectionChange?.(event);
      }}
      mic={mic}
      below={below}
    />
  );
}

/** Puts the keyboard away. Return can't, in a box where it starts a new line. */
function DoneButton() {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close the keyboard"
      accessibilityHint="What you typed stays"
      onPress={() => Keyboard.dismiss()}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <DownIcon color={colors.onSurfaceRaised} />
    </Pressable>
  );
}

type BoxProps = Omit<
  Props,
  'mic' | 'talk' | 'gameId' | 'fills' | 'writes' | 'page' | 'savesItself' | 'row'
> & {
  mic?: ReactNode;
  below?: ReactNode;
};

/** About two lines of a list. */
const foundRoom = 110;

/** What every text box of the app has in common. */
function useInput({ label, lines }: Pick<Props, 'label' | 'lines'>) {
  const { colors, dark } = useTheme();
  return {
    accessibilityLabel: label,
    autoCorrect: false,
    placeholderTextColor: colors.textMuted,
    selectionColor: colors.accent,
    keyboardAppearance: dark ? 'dark' : 'light',
    multiline: Boolean(lines),
    // Number keys get a bar with Done from this.
    returnKeyType: lines ? undefined : 'done',
  } as const;
}

const useHeightOf = () => {
  const { type } = useTheme();
  return (count: number) => count * type.body.lineHeight + space.md;
};

/** The field itself, with its label above. */
function Box({ label, hideLabel, large, lines, mic, below, note, finds, ...rest }: BoxProps) {
  const styles = useStyles(makeStyles);
  const input = useInput({ label, lines });
  const heightOf = useHeightOf();
  const [isTyping, setIsTyping] = useState(false);
  const { box, setIsTyping: seeAbove } = useAboveKeyboard(finds ? foundRoom : 0);
  return (
    <View ref={box} collapsable={false} style={styles.field}>
      {!hideLabel && <AppText variant="small">{label}</AppText>}
      <View style={styles.row}>
        {mic && <View style={styles.onLeft}>{mic}</View>}
        <TextInput
          {...input}
          // The X stays when the keyboard goes, because the list under it is still narrowed down then.
          clearButtonMode={finds ? 'always' : undefined}
          {...rest}
          onFocus={(event) => {
            setIsTyping(true);
            seeAbove(true);
            rest.onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsTyping(false);
            seeAbove(false);
            rest.onBlur?.(event);
          }}
          style={[
            styles.input,
            styles.frame,
            styles.inRow,
            large && styles.large,
            lines ? { minHeight: heightOf(lines), textAlignVertical: 'top' } : null,
          ]}
        />
        {lines !== undefined && isTyping && (
          <RiseWithKeyboard style={[styles.frame, styles.onRight]}>
            <DoneButton />
          </RiseWithKeyboard>
        )}
      </View>
      {note && <AppText variant="small">{note}</AppText>}
      {below}
    </View>
  );
}

type PageProps = {
  /** `code` keeps every sign as typed. `plain` is for words that leave the app, so it has no Notepad either. */
  writes?: Writes;
  /** The page these words have in Notepad mode, when they are in the journal already. */
  page?: PageRef;
  /** There is no Save button, because every letter is saved. */
  savesItself?: boolean;
  /** A row over the words while the box covers the page. `shrink` puts it back, such as before saving. */
  row?: (shrink: () => void) => ReactNode;
};

/** iOS says where a tap put the cursor a moment after the box has it. */
const cursorMs = 40;

/**
 * A large text box. On the page it has the microphone in one corner and Notepad mode in the other. A tap in the
 * words slides it up over the page, in `WritingSheet`, and the page underneath keeps the words all along.
 */
function PageField({
  label,
  hideLabel,
  large: _,
  lines = 5,
  fills = false,
  writes = 'page',
  page,
  savesItself = false,
  row,
  mic: canTalk,
  talk,
  gameId,
  value = '',
  onChangeText,
  ref,
  ...rest
}: Props) {
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const input = useInput({ label, lines });
  const heightOf = useHeightOf();
  useContent(fills ? 'text' : null, use(ContentContext));
  const params = useLocalSearchParams<{ id?: string }>();
  const game = gameId ?? params.id ?? null;
  const { dictation, mic, below } = useTalk({
    label,
    lines,
    value,
    onChangeText,
    talk,
    gameId,
  });

  const frame = useRef<ViewInstance>(null);
  /** Null until the player has been in the box, so the cursor goes to the end. */
  const cursor = useRef<Selection | null>(null);
  const [sheet, setSheet] = useState<{
    from: number;
    at: number;
    isLeaving: boolean;
  } | null>(null);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ value, onChangeText });
  useEffect(() => {
    latest.current = { value, onChangeText };
  });
  const place = () => rectOf(frame.current)?.y ?? 0;
  const open = (from = place()) => {
    dictation.onTyped();
    // Android gives the cursor back to the box underneath afterwards. That would bring the keys back, and a tap
    // in it would do nothing.
    if (isAndroid) Keyboard.dismiss();
    const end = latest.current.value.length;
    setSheet({
      from,
      at: Math.min(cursor.current?.start ?? end, end),
      isLeaving: false,
    });
  };
  const shrink = () => setSheet((now) => now && { ...now, from: place(), isLeaving: true });

  // The box over the page has words of its own, so nothing from elsewhere may come in under it.
  const written = sheet && page ? pageKey(page) : null;
  useEffect(() => (written ? holdPage(written) : undefined), [written]);

  const raiseKeys = useShowKeyboard();
  const loan = useRef<string | null>(null);
  useEffect(
    () => () => {
      clearTimeout(opening.current);
      if (loan.current) returnTextBox(loan.current);
    },
    [],
  );
  const toNotepad = () => {
    dictation.onTyped();
    const wasOpen = sheet !== null;
    const { length } = latest.current.value;
    const box: LentBox = {
      gameId: game,
      label,
      page: page ?? null,
      isCode: writes === 'code',
      savesItself,
      text: latest.current.value,
      selection: cursor.current ?? { start: length, end: length },
      wasOpen,
      write: (text) => {
        box.text = text;
        latest.current.onChangeText?.(text);
      },
      onBack: () => {
        if (loan.current) returnTextBox(loan.current);
        loan.current = null;
        cursor.current = box.selection;
        // The words are in sight already, so nothing slides.
        if (wasOpen) open(0);
      },
    };
    loan.current = lendTextBox(box);
    raiseKeys(rest.autoCapitalize === 'none' ? null : box.text.slice(0, box.selection.start));
    // It leaves as soon as this page is no longer the one in front, so the page isn't seen in between. The
    // browser's keeps the cursor to itself while it is there.
    if (Platform.OS !== 'ios') setSheet(null);
    openNotepad(game ?? undefined, undefined, loan.current);
  };

  return (
    <View style={[styles.field, fills && styles.fills]}>
      {!hideLabel && <AppText variant="small">{label}</AppText>}
      <View ref={frame} collapsable={false} style={[styles.frame, fills && styles.fills]}>
        <TextInput
          {...input}
          {...rest}
          ref={ref}
          value={value}
          onChangeText={(text) => {
            dictation.onTyped();
            onChangeText?.(text);
          }}
          onSelectionChange={({ nativeEvent }) => {
            cursor.current = nativeEvent.selection;
            dictation.onCursor(nativeEvent.selection);
          }}
          onFocus={(event) => {
            rest.onFocus?.(event);
            clearTimeout(opening.current);
            // No keyboard covers the box on a PC, so it stays where it is.
            if (isDesktop) return;
            opening.current = setTimeout(() => open(), cursorMs);
          }}
          style={[
            styles.input,
            {
              textAlignVertical: 'top',
              minHeight: Math.max(heightOf(2), heightOf(lines) - buttonSize),
            },
            fills && styles.fills,
          ]}
        />
        <View style={styles.under}>
          <View>{canDictate && canTalk && mic}</View>
          {writes !== 'plain' && (
            <View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open in Notepad: ${label}`}
                accessibilityHint="The same words, in Notepad mode"
                onPress={toNotepad}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
                <TabGlyph name="pad" color={colors.onSurfaceRaised} />
              </Pressable>
            </View>
          )}
        </View>
      </View>
      {below}
      {sheet && (
        <WritingSheet
          {...sheet}
          startAt={sheet.at}
          onGone={() => setSheet(null)}
          onShrink={shrink}
          label={label}
          hint={rest.placeholder}
          value={value}
          writes={writes}
          capitalizes={rest.autoCapitalize !== 'none'}
          corrects={rest.autoCorrect === true}
          gameId={game}
          onChange={(text, selection) => {
            cursor.current = selection;
            if (text !== latest.current.value) onChangeText?.(text);
          }}
          onNotepad={writes === 'plain' ? null : toNotepad}
          row={row?.(shrink)}
        />
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    field: { gap: space.xs },
    fills: { flexGrow: 1, flexShrink: 1 },
    row: { flexDirection: 'row' },
    frame: {
      borderWidth,
      ...edges(theme, 'sunken', theme.colors.boxLine),
      backgroundColor: theme.colors.box,
    },
    // The browser gives a box a width of its own.
    inRow: { flex: 1, minWidth: 0 },
    input: {
      minHeight: 46,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      color: theme.colors.text,
      ...theme.type.body,
      // A line height pushes typed text off center on iPhone.
      lineHeight: undefined,
      fontSize: 16,
    },
    large: { minHeight: 54, fontSize: theme.largeInput },
    // As tall as the box, with one line between it and them.
    onLeft: { marginRight: -borderWidth },
    onRight: { marginLeft: -borderWidth },
    // They lie on the line around the page.
    under: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      height: buttonSize,
      margin: -borderWidth,
      marginTop: 0,
    },
    button: {
      width: buttonSize,
      minHeight: buttonSize,
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      ...edges(theme, 'raised', theme.colors.boxLine),
      backgroundColor: theme.colors.surfaceRaised,
    },
    micOn: { backgroundColor: theme.colors.accent },
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 1 }, { translateY: 1 }],
    },
  });
