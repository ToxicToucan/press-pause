/** The bar over the keyboard, with bold, lists, links and the speaker. */

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import { keyWidth } from '@/domain/basics/key-width';
import {
  applyAction,
  editBetween,
  finishLink,
  linkBeingTyped,
  type EditAction,
  type Selection,
} from '@/domain/writing/markdown-edit';
import type { Statement } from '@/domain/listen/narration';
import { suggest, type Target } from '@/domain/writing/notepad';
import { readTexts } from '@/domain/writing/reading';
import { skipSeconds } from '@/domain/listen/skip';
import { voiceSpeeds } from '@/domain/listen/voice';
import { canDictate } from '@/state/dictation';
import { lockScreenTitles } from '@/state/listen/lock-screen';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { ReadingSpeed, ReadingTrouble, useReadAloud } from '@/components/listen/read-aloud';
import { TabGlyph } from '@/components/tabs/tab-box';
import type { TabIcon } from '@/components/tabs/tab-icons';
import { VoiceOffer } from '@/components/listen/voice-offer';

import { DownIcon, MicIcon } from './mic-icon';
import type { Editor } from './note-editor';
import { HearingDownload } from './hearing-pack';
import { useDictation } from './use-dictation';

/** What is written in a box: Markdown, a code whose every sign counts, or plain words for somewhere else. */
export type Writes = 'page' | 'code' | 'plain';

type Props = {
  editor: RefObject<Editor | null>;
  /** What is in the box now, and where the cursor is. */
  text: string;
  selection: Selection;
  /** What a link can go to. */
  targets: Target[];
  gameId?: string;
  writes?: Writes;
  /** The other side of the same words: Notepad mode, or the app. */
  flip: { icon: TabIcon; label: string; hint: string; onPress: () => void } | null;
  /** The keyboard is up. */
  isTyping: boolean;
  /** Under the bar, where it reaches the end of the screen. */
  bottom?: number;
};

/** What the buttons put around the words. */
const signs: Record<Exclude<EditAction, 'task' | 'bullet'>, [sign: string, label: string]> = {
  heading: ['H', 'Heading'],
  bold: ['B', 'Bold'],
  // They stay on one line.
  link: ['[[\u00a0]]', 'Link to something in this game'],
};

/** The signs of a link need more room than a drawing. */
const linkExtra = 12;
/** The bar is low, so its keys also take taps this far above it. */
const above = 6;

/**
 * The buttons over the keyboard. The way to the other side is always at the left end and the arrow that
 * closes the keyboard at the right end, and the rest slides between them. While a link is typed, what it can
 * go to is above them.
 */
export function FormatBar({
  editor,
  text,
  selection,
  targets,
  gameId,
  writes = 'page',
  flip,
  isTyping,
  bottom = 0,
}: Props) {
  const styles = useStyles(makeStyles);
  const [room, setRoom] = useState(0);
  /** What is read aloud, with a number that tells one tap on the speaker from the next. */
  const [said, setSaid] = useState<{ key: number; text: string; statements: Statement[] } | null>(null);
  // Typing ends it, or it would go on with old words.
  if (said && said.text !== text) setSaid(null);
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
    setSaid(null);
    asked.current = text;
    dictation.onCursor(selection);
    dictation.toggle();
  };
  const listen = () => {
    if (isOn) dictation.toggle();
    const picked = text.slice(selection.start, selection.end);
    const { statements } = readTexts([['text', null, picked.trim() ? picked : text, writes === 'code']]);
    if (statements.length > 0) setSaid({ key: (said?.key ?? 0) + 1, text, statements });
  };
  const link = writes === 'page' ? linkBeingTyped(text, selection) : null;
  const found = link ? suggest(targets, link.typed) : [];
  const count = (canDictate ? 1 : 0) + (writes === 'page' ? 7 : 2);
  const width = keyWidth(room, count, writes === 'page' ? linkExtra : 0);
  const button = (action: keyof typeof signs) => (
    <Key
      label={signs[action][1]}
      width={action === 'link' ? width + linkExtra : width}
      onPress={() => act(action)}>
      {(color) => <Sign color={color}>{signs[action][0]}</Sign>}
    </Key>
  );
  const icon = (label: string, name: TabIcon, onPress: () => void, isOff = false) => (
    <Key label={label} width={width} isOff={isOff} onPress={onPress}>
      {(color) => <TabGlyph name={name} color={color} />}
    </Key>
  );
  const ends = {
    first: flip && (
      <View style={styles.first}>
        <Key label={flip.label} hint={flip.hint} onPress={flip.onPress}>
          {(color) => <TabGlyph name={flip.icon} color={color} />}
        </Key>
        <View style={[styles.line, styles.onRight]} />
      </View>
    ),
    last: (
      <View style={styles.last}>
        <Key
          label="Close the keyboard"
          hint="What you typed stays"
          isOff={!isTyping}
          onPress={() => editor.current?.close()}>
          {(color) => <DownIcon color={color} />}
        </Key>
        <View style={[styles.line, styles.onLeft]} />
      </View>
    ),
  };
  return (
    <View style={styles.all}>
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
      {dictation.asks && (
        <View style={styles.note}>
          <HearingDownload />
        </View>
      )}
      {dictation.problem && (
        <View style={styles.note}>
          <AppText variant="small" accessibilityLiveRegion="polite">
            {dictation.problem}
          </AppText>
        </View>
      )}
      {said ? (
        <ListenBar
          key={said.key}
          statements={said.statements}
          bottom={bottom}
          onDone={() => setSaid(null)}
          {...ends}
        />
      ) : (
        <Bar bottom={bottom} {...ends}>
          {/* A tap here must not put the keys away. */}
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="always"
            showsHorizontalScrollIndicator={false}
            onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}
            style={styles.middle}>
            {canDictate && (
              <Key
                label={isOn ? 'Stop listening' : 'Talk instead of typing'}
                width={width}
                isOn={isOn}
                onPress={talk}>
                {(color) => <MicIcon on={isOn} color={color} />}
              </Key>
            )}
            {icon('Listen to what you wrote', 'speaker', listen, !text.trim())}
            {icon('Undo', 'undo', () => editor.current?.undo())}
            {writes === 'page' && (
              <>
                {button('heading')}
                {button('bold')}
                {icon('Box to tick', 'box', () => act('task'))}
                {icon('List', 'list', () => act('bullet'))}
                {button('link')}
              </>
            )}
          </ScrollView>
        </Bar>
      )}
    </View>
  );
}

type Ends = { first: ReactNode; last: ReactNode; bottom: number };

/** The row of keys above the keyboard. */
function Bar({ first, last, bottom, children }: Ends & { children: ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      <View style={styles.back} pointerEvents="none" />
      {first}
      {children}
      {last}
    </View>
  );
}

/** The same bar while it reads: the controls of Listen are between its ends until Stop, or until it is done. */
function ListenBar({ statements, onDone, ...ends }: Ends & { statements: Statement[]; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const reader = useReadAloud(statements, true, lockScreenTitles.page);
  const [picksSpeed, setPicksSpeed] = useState(false);
  const { state, back, forward, pause, resume, stop, voice } = reader;
  const isDone = state === 'finished';
  // The newest `onDone` is kept aside, so a new one doesn't count as being done again.
  const latest = useRef(onDone);
  useEffect(() => {
    latest.current = onDone;
  });
  useEffect(() => {
    if (isDone) latest.current();
  }, [isDone]);
  const isPaused = state === 'paused';
  const note = String(voice?.skip ?? skipSeconds);
  const helps = reader.isAsking || reader.isPreparing || state === 'unavailable' || picksSpeed;
  return (
    <>
      {helps && (
        <ScrollView style={[styles.note, styles.help]} keyboardShouldPersistTaps="always">
          {reader.isAsking ? (
            <VoiceOffer />
          ) : state === 'unavailable' ? (
            <AppText accessibilityLiveRegion="polite">
              This {thisDevice} can&apos;t read aloud right now. Your words are still here.
            </AppText>
          ) : (
            <ReadingTrouble reader={reader} />
          )}
          {picksSpeed && <ReadingSpeed reader={reader} />}
        </ScrollView>
      )}
      <Bar {...ends}>
        <View style={[styles.middle, styles.controls]}>
          <Key label={`Back ${note} seconds`} onPress={back}>
            {(color) => (
              <>
                <Sign color={color}>{note}</Sign>
                <TabGlyph name="rewind" color={color} />
              </>
            )}
          </Key>
          <Key label={isPaused ? 'Go on' : 'Pause'} onPress={isPaused ? resume : pause}>
            {(color) => <TabGlyph name={isPaused ? 'play' : 'pause'} color={color} />}
          </Key>
          <Key label={`Forward ${note} seconds`} onPress={forward}>
            {(color) => (
              <>
                <TabGlyph name="skip" color={color} />
                <Sign color={color}>{note}</Sign>
              </>
            )}
          </Key>
          <Key
            label="Stop"
            onPress={() => {
              stop();
              onDone();
            }}>
            {(color) => <TabGlyph name="stop" color={color} />}
          </Key>
          {voice && (
            <Key
              label={`Change the speed, now ${voiceSpeeds[voice.speed].spoken}`}
              onPress={() => setPicksSpeed(!picksSpeed)}>
              {(color) => <Sign color={color}>{voiceSpeeds[voice.speed].label}</Sign>}
            </Key>
          )}
        </View>
      </Bar>
    </>
  );
}

const Sign = ({ color, children }: { color: string; children: string }) => (
  <AppText variant="control" maxFontSizeMultiplier={1.4} numberOfLines={1} style={{ color }}>
    {children}
  </AppText>
);

type KeyProps = {
  label: string;
  hint?: string;
  width?: number;
  isOn?: boolean;
  isOff?: boolean;
  onPress: () => void;
  children: (color: string) => ReactNode;
};

/** One key of the bar. */
function Key({ label, hint, width, isOn, isOff, onPress, children }: KeyProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: isOff }}
      disabled={isOff}
      onPress={onPress}
      style={({ pressed }) => [styles.key, width !== undefined && { width }, pressed && styles.pressed]}>
      <View style={[styles.face, isOn && styles.on, isOff && styles.off]}>
        {children(isOn ? colors.onAccent : colors.onSurfaceRaised)}
      </View>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    // Over the last points of the page, for the taps above the bar.
    all: { zIndex: 1 },
    found: {
      borderTopWidth: borderWidth,
      borderColor: theme.colors.panelLine,
      backgroundColor: theme.colors.surface,
      marginBottom: -above,
      paddingBottom: above,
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
    note: {
      padding: space.md,
      borderTopWidth: borderWidth,
      borderColor: theme.colors.panelLine,
      backgroundColor: theme.colors.surface,
    },
    // The question about a voice is long, and the words stay in sight.
    help: { flexGrow: 0, maxHeight: 220 },
    bar: { flexDirection: 'row', marginTop: -above },
    back: {
      ...StyleSheet.absoluteFill,
      top: above,
      borderTopWidth: borderWidth,
      borderColor: theme.colors.panelLine,
      backgroundColor: theme.colors.surfaceRaised,
    },
    first: { width: 42 + borderWidth, paddingRight: borderWidth },
    last: { width: 42 + borderWidth, paddingLeft: borderWidth },
    line: {
      position: 'absolute',
      top: above,
      bottom: 0,
      width: borderWidth,
      backgroundColor: theme.colors.panelLine,
    },
    onLeft: { left: 0 },
    onRight: { right: 0 },
    middle: { flex: 1 },
    controls: { flexDirection: 'row', justifyContent: 'space-around' },
    key: { minWidth: 42, height: 44, paddingTop: above + borderWidth },
    face: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
    on: { backgroundColor: theme.colors.accent },
    off: { opacity: 0.35 },
    pressed: { opacity: 0.6 },
  });
