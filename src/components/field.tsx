import { use, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { canDictate } from '@/state/dictation';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';
import { MicIcon } from './mic-icon';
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

/** A page to write on keeps its full width, with the microphone in its corner. */
const isTall = (lines = 1) => lines >= 5;

function TalkField({ talk, gameId, ...props }: Omit<Props, 'mic'>) {
  const { label, lines, value = '', onChangeText, onSelectionChange } = props;
  const { colors } = useTheme();
  const styles = useStyles(makeStyles);
  const dictation = useDictation({ value, onChange: onChangeText, oneLine: !lines, atOnce: talk, gameId });
  const on = dictation.state !== 'off';
  const isPage = isTall(lines);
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
      beside={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={on ? 'Stop listening' : `Talk instead of typing: ${label}`}
          onPress={dictation.toggle}
          style={({ pressed }) => [
            styles.mic,
            isPage && styles.corner,
            on && styles.micOn,
            pressed && styles.pressed,
          ]}>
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

type BoxProps = Omit<Props, 'mic' | 'talk' | 'gameId'> & { beside?: ReactNode; below?: ReactNode };

function Box({ label, hideLabel, large, lines, height, fills: canFill, beside, below, ...rest }: BoxProps) {
  const { colors, dark, type } = useTheme();
  const styles = useStyles(makeStyles);
  // One line stays one line, and a height of its own is above the keys.
  const isLarge = canFill && lines !== undefined;
  useContent(isLarge ? 'text' : null, use(ContentContext));
  const fills = isLarge && height === undefined;
  return (
    <View style={[styles.field, fills && styles.fills]}>
      {!hideLabel && <AppText variant="small">{label}</AppText>}
      <View style={[styles.row, fills && styles.fills]}>
        <TextInput
          accessibilityLabel={label}
          autoCorrect={false}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accent}
          keyboardAppearance={dark ? 'dark' : 'light'}
          multiline={Boolean(lines)}
          {...rest}
          style={[
            styles.input,
            large && styles.large,
            lines ? { minHeight: lines * type.body.lineHeight + space.md, textAlignVertical: 'top' } : null,
            height !== undefined && { minHeight: 0, height },
            beside && isTall(lines) ? styles.aboveCorner : null,
          ]}
        />
        {beside}
      </View>
      {below}
    </View>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    field: { gap: space.xs },
    fills: { flexGrow: 1, flexShrink: 1 },
    // The microphone is as tall as its box.
    row: { flexDirection: 'row' },
    input: {
      flex: 1,
      // The browser gives a box a width of its own.
      minWidth: 0,
      minHeight: 46,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderWidth,
      ...edges(theme, 'sunken', theme.colors.boxLine),
      backgroundColor: theme.colors.box,
      color: theme.colors.text,
      ...theme.type.body,
      // A line height pushes typed text off center on iPhone.
      lineHeight: undefined,
      fontSize: 16,
    },
    large: { minHeight: 54, fontSize: theme.largeInput },
    mic: {
      width: 46,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      // One line between the box and the button.
      marginLeft: -borderWidth,
      borderWidth,
      ...edges(theme, 'raised', theme.colors.boxLine),
      backgroundColor: theme.colors.surfaceRaised,
    },
    corner: { position: 'absolute', right: 0, bottom: 0, height: 46 },
    // The last line stays clear of the microphone.
    aboveCorner: { paddingBottom: 50 },
    micOn: { backgroundColor: theme.colors.accent },
    pressed: { opacity: 0.8, transform: [{ translateX: 1 }, { translateY: 1 }] },
  });
