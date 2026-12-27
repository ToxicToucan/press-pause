import { use, useState, type ComponentProps, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { canDictate } from '@/state/dictation';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';

import { useAboveKeys } from './above-keys';
import { AppText } from './app-text';
import { RiseWithKeys } from './feel';
import { DoneIcon, MicIcon } from './mic-icon';
import { ContentContext, useContent } from './page-end';
import { useDictation } from './use-dictation';

type Props = Omit<ComponentProps<typeof TextInput>, 'style'> & {
  label: string;
  hideLabel?: boolean;
  large?: boolean;
  lines?: number;
  /** Exactly this tall. Longer text then scrolls inside the box. */
  height?: number;
  /** Takes what room is left in a window that reaches the end of its page. `lines` is the least. */
  fills?: boolean;
  /** False for a box where talking makes no sense. Numbers and links never have a microphone. */
  mic?: boolean;
  /** Starts listening as soon as the box appears. */
  talk?: boolean;
  /** The game it is about, on pages that aren't a game's own. */
  gameId?: string;
};

/** A box to type or talk in. */
export function Field({ mic = true, ...props }: Props) {
  const { keyboardType = 'default' } = props;
  return canDictate && mic && keyboardType === 'default' ? <TalkField {...props} /> : <Box {...props} />;
}

/** The buttons of a text box are this wide, and at least this tall. */
const buttonSize = 46;

function TalkField({ talk, gameId, ...props }: Omit<Props, 'mic'>) {
  const { label, lines, value = '', onChangeText, onSelectionChange } = props;
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const dictation = useDictation({ value, onChange: onChangeText, oneLine: !lines, atOnce: talk, gameId });
  const on = dictation.state !== 'off';
  return (
    <Box
      {...props}
      onChangeText={(text) => {
        dictation.onTyped();
        onChangeText?.(text);
      }}
      onSelectionChange={(event) => {
        dictation.onCursor(event.nativeEvent.selection);
        onSelectionChange?.(event);
      }}
      mic={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={on ? 'Stop listening' : `Talk instead of typing: ${label}`}
          onPress={dictation.toggle}
          style={({ pressed }) => [styles.button, on && styles.micOn, pressed && styles.pressed]}>
          <MicIcon on={on} color={on ? colors.onAccent : colors.onSurfaceRaised} />
        </Pressable>
      }
      below={
        (on || dictation.problem) && (
          <AppText variant="small" accessibilityLiveRegion="polite">
            {dictation.problem ??
              (dictation.state === 'listening'
                ? 'Listening. Tap the square when you’re done.'
                : 'One moment')}
          </AppText>
        )
      }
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
      <DoneIcon color={colors.onSurfaceRaised} />
    </Pressable>
  );
}

type BoxProps = Omit<Props, 'mic' | 'talk' | 'gameId'> & { mic?: ReactNode; below?: ReactNode };

function Box({ label, hideLabel, large, lines, height, fills: canFill, mic, below, ...rest }: BoxProps) {
  const { colors, dark, type } = useTheme();
  const styles = useStyles(makeStyles);
  const [isTyping, setIsTyping] = useState(false);
  const { box, setIsTyping: seeAbove } = useAboveKeys(height !== undefined);
  // One line stays one line, and a height of its own is above the keys.
  const isLarge = canFill && lines !== undefined;
  useContent(isLarge ? 'text' : null, use(ContentContext));
  const fills = isLarge && height === undefined;
  // A page to write on keeps its full width, with the buttons in a row under the words.
  const isPage = lines !== undefined && (isLarge || lines >= 5);
  const done = lines !== undefined && isTyping && <DoneButton />;
  const heightOf = (count: number) => count * type.body.lineHeight + space.md;
  const input = (
    <TextInput
      accessibilityLabel={label}
      autoCorrect={false}
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.accent}
      keyboardAppearance={dark ? 'dark' : 'light'}
      multiline={Boolean(lines)}
      // Number keys get a bar with Done from this.
      returnKeyType={lines ? undefined : 'done'}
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
        !isPage && [styles.frame, styles.inRow],
        large && styles.large,
        lines ? { minHeight: heightOf(lines), textAlignVertical: 'top' } : null,
        isPage && { minHeight: Math.max(heightOf(2), heightOf(lines) - buttonSize) },
        height !== undefined && {
          minHeight: 0,
          height: isPage ? height - buttonSize - borderWidth : height,
        },
        isPage && fills && styles.fills,
      ]}
    />
  );
  return (
    <View ref={box} collapsable={false} style={[styles.field, fills && styles.fills]}>
      {!hideLabel && <AppText variant="small">{label}</AppText>}
      {isPage ? (
        <View style={[styles.frame, fills && styles.fills]}>
          {input}
          <View style={styles.under}>
            <View>{mic}</View>
            {done && <RiseWithKeys>{done}</RiseWithKeys>}
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          {mic && <View style={styles.onLeft}>{mic}</View>}
          {input}
          {done && <RiseWithKeys style={[styles.frame, styles.onRight]}>{done}</RiseWithKeys>}
        </View>
      )}
      {below}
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
    pressed: { opacity: 0.8, transform: [{ translateX: 1 }, { translateY: 1 }] },
  });
