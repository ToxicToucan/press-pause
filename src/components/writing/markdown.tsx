/** Shows what the player wrote with its headings, lists and links. */

import { Fragment, useMemo, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  readMarkdown,
  wordsBetween,
  type LineKind,
  type MarkdownLine,
  type Style,
} from '@/domain/writing/markdown';
import { wordPlaces, type Stretch } from '@/domain/listen/word-places';
import type { Line } from '@/domain/writing/reading';
import { useLitWord } from '@/state/listen/lit-word';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { useFollowLine } from '@/components/listen/follow-line';
import { AppText } from '@/components/ui/app-text';

/** What a tap on the words does. Each part that is left out does nothing. */
export type MarkdownTaps = {
  /** Opens what a [[link]] goes to. */
  onLink?: (name: string) => void;
  /** Whether there is something behind a link. */
  isKnown?: (name: string) => boolean;
  onUrl?: (url: string) => void;
  /** Ticks the box of the line that starts there. */
  onTick?: (from: number) => void;
  /** Anywhere else in the words. `at` is the end of that sentence. */
  onWords?: (at: number) => void;
};

type Props = MarkdownTaps & {
  text: string;
  /** The same text cut into sentences, for a voice that reads it. */
  lines: Line[];
  /** The sentence that is being said. */
  now?: string;
  /** Set while a tap on a sentence reads from there. */
  onSentence?: (line: Line) => void;
  /** Shows every sign as it was typed, for a code. */
  isCode?: boolean;
  /** For a code, which is easier to copy by eye in wide letters. */
  isLarge?: boolean;
};

/** A stretch of letters that look the same. */
type Piece = { from: number; to: number; style: Style | null };

/** Lines that are drawn as one text, so a player can select across them. */
type Block = { kind: LineKind; lines: MarkdownLine[] };

const together: readonly LineKind[] = ['text', 'code'];

/** Puts lines together that belong together, such as the lines of a paragraph. Each block is drawn as one. */
function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of readMarkdown(text)) {
    const last = blocks.at(-1);
    if (last && last.kind === line.kind && together.includes(line.kind)) last.lines.push(line);
    else blocks.push({ kind: line.kind, lines: [line] });
  }
  // Empty lines before something else, such as a list, are only space.
  return blocks.flatMap((block) => {
    if (block.kind !== 'text') return [block];
    const end = block.lines.findLastIndex((line) => line.to > line.from) + 1;
    const parts = [block.lines.slice(0, end), block.lines.slice(end)];
    return parts.filter((lines) => lines.length > 0).map((lines) => ({ ...block, lines }));
  });
}

/** The letters of these lines without their signs, and the line breaks between them. */
function piecesOf(lines: MarkdownLine[]): Piece[] {
  return lines.flatMap(({ from, to, words, kind, runs }, at): Piece[] => {
    const shown = runs
      .filter(({ style, from: start }) => !style.sign && !(kind === 'number' && start < words))
      .map((run): Piece => ({ ...run, style: Object.keys(run.style).length > 0 ? run.style : null }));
    const next = lines[at + 1];
    return next ? [...shown, { from: to, to: next.from, style: null }] : shown.filter(() => to >= from);
  });
}

const isWhole = ({ style }: Piece) => style === null;

type NowProps = {
  text: string;
  line: Line;
  /** The letters of it that are drawn. */
  shown: Stretch[];
  children: (lit: Stretch | null) => ReactNode;
};

/** The sentence that is being said. It is drawn again for each word, and the rest of the page isn't. */
function LitSentence({ text, line, shown, children }: NowProps) {
  const word = useLitWord();
  const ends = shown.map(({ from, to }) => `${from}-${to}`).join();
  const places = useMemo(
    () =>
      wordPlaces(
        text,
        ends.split(',').map((pair) => {
          const [from, to] = pair.split('-').map(Number);
          return { from, to };
        }),
        line.text,
      ),
    [text, ends, line.text],
  );
  return children(word === null ? null : (places[word] ?? null));
}

/** Cuts the pieces where the word begins and ends that is being said. */
function cutAt(pieces: Piece[], lit: Stretch | null): Piece[] {
  if (!lit) return pieces;
  return pieces.flatMap((piece) => {
    const cuts = [lit.from, lit.to].filter((at) => at > piece.from && at < piece.to);
    const ends = [piece.from, ...cuts, piece.to];
    return ends.slice(1).map((to, at) => ({ ...piece, from: ends[at], to }));
  });
}

/** What the player wrote, with its Markdown drawn instead of shown. Every word is there, never cut short. */
export function MarkdownText({ text, lines, now, onSentence, isCode, isLarge, ...taps }: Props) {
  const { onLink, isKnown, onUrl, onTick, onWords } = taps;
  const styles = useStyles(makeStyles);
  const { colors, boldFont, italicFont } = useTheme();

  // A piece of text can be several things at once, such as a bold link, so its looks are added up.
  const lookOf = (style: Style): TextStyle[] => [
    ...(style.bold ? [boldFont ? { fontFamily: boldFont } : styles.bold] : []),
    ...(style.italic ? [{ fontFamily: italicFont }] : []),
    ...(style.strike ? [styles.strike] : []),
    ...(style.code ? [styles.code] : []),
    ...(style.marked ? [styles.marked] : []),
    ...(style.url || (style.link && (isKnown?.(style.link) ?? true)) ? [styles.link] : []),
    ...(style.link && isKnown && !isKnown(style.link) ? [styles.unknown] : []),
  ];

  // The page follows the voice. A sentence has no place of its own on the screen, so its letters say about where
  // in its block it is.
  const said = useRef<ViewInstance>(null);
  const line = lines.find(({ id }) => id === now);
  const blocks = useMemo(() => (isCode ? [] : toBlocks(text)), [isCode, text]);
  const around = isCode
    ? { from: 0, to: text.length }
    : blocks
        .map(({ lines: some }) => ({ from: some[0].from, to: some.at(-1)!.to }))
        .findLast(({ from, to }) => line && from <= line.from && line.from < to);
  const partOf = (at: number) =>
    around ? Math.min(1, (at - around.from) / Math.max(1, around.to - around.from)) : 0;
  useFollowLine(said, line?.id, line && { from: partOf(line.from), to: partOf(line.to) });

  /** The end of a sentence, without the spaces and line breaks after it. */
  const endOf = ({ from, shown }: Line) => from + shown.trimEnd().length;

  /** Words drawn inside a sentence, so the one being said can be marked as a whole. */
  const draw = (pieces: Piece[], end: number) => {
    const from = pieces[0]?.from ?? end;
    const to = pieces.at(-1)?.to ?? end;
    return lines
      .filter((line) => line.to > from && line.from < to)
      .map((line) => {
        // A sentence and a piece of bold text can begin and end in different places. So every piece is cut
        // where the sentence is.
        const inside = pieces
          .filter((piece) => piece.to > line.from && piece.from < line.to)
          .map((piece) => ({
            ...piece,
            from: Math.max(piece.from, line.from),
            to: Math.min(piece.to, line.to),
          }));
        const isNow = line.id === now;
        const sentence = (lit: Stretch | null) => (
          <Text
            key={line.id}
            testID={isNow ? 'line-now' : undefined}
            onPress={
              onSentence && line.text ? () => onSentence(line) : onWords && (() => onWords(endOf(line)))
            }
            suppressHighlighting={!onSentence}
            style={isNow && styles.now}>
            {inside.every(isWhole) && !lit
              ? inside.map((piece) => text.slice(piece.from, piece.to)).join('')
              : cutAt(inside, lit).map(({ from: start, to: stop, style }) => {
                  const words = text.slice(start, stop);
                  const isLit = lit !== null && start >= lit.from && stop <= lit.to;
                  if (!style && !isLit) return words;
                  if (!style)
                    return (
                      <Text key={start} testID="word-now" style={styles.lit}>
                        {words}
                      </Text>
                    );
                  const { link, url } = style;
                  const open = link ? onLink && (() => onLink(link)) : url && onUrl && (() => onUrl(url));
                  return (
                    <Text
                      key={start}
                      accessibilityRole={open ? 'link' : undefined}
                      onPress={onSentence ? undefined : open || undefined}
                      testID={isLit ? 'word-now' : undefined}
                      style={[...lookOf(style), isNow && styles.nowInside, isLit && styles.lit]}>
                      {words}
                    </Text>
                  );
                })}
          </Text>
        );
        if (!isNow) return sentence(null);
        return (
          <LitSentence key={line.id} text={text} line={line} shown={inside}>
            {sentence}
          </LitSentence>
        );
      });
  };

  if (isCode) {
    return (
      <AppText
        ref={said}
        variant={isLarge ? 'cardTitle' : 'body'}
        accessibilityRole="text"
        selectable={!onWords}>
        {draw([{ from: 0, to: text.length, style: null }], text.length)}
      </AppText>
    );
  }

  // Each kind of block has its own way to be drawn. What isn't named is a paragraph.
  return blocks.map(({ kind, lines: some }) => {
    const [{ from, to, level, done, words }] = some;
    const pieces = piecesOf(some);
    const end = some.at(-1)!.to;
    const inside = draw(pieces, end);
    const key = from;
    const ref = around?.from === from ? said : undefined;
    switch (kind) {
      case 'fence':
        return <Fragment key={key} />;
      case 'rule':
        return <View key={key} style={styles.rule} />;
      case 'heading':
        return (
          <AppText
            key={key}
            ref={ref}
            variant={level === 1 ? 'cardTitle' : 'label'}
            tone={level === 2 ? 'link' : 'text'}
            style={from > 0 && styles.heading}
            selectable={!onWords}>
            {inside}
          </AppText>
        );
      case 'code':
        return (
          <View key={key} ref={ref} style={styles.block}>
            <AppText selectable={!onWords}>{inside}</AppText>
          </View>
        );
      case 'quote':
        return (
          <View key={key} ref={ref} style={styles.quote}>
            <AppText tone="textMuted" selectable={!onWords}>
              {inside}
            </AppText>
          </View>
        );
      case 'task':
      case 'bullet':
      case 'number':
        return (
          <View key={key} ref={ref} style={[styles.item, { marginLeft: level * space.lg }]}>
            {kind === 'task' ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                aria-checked={done}
                accessibilityLabel={wordsBetween(text, some, words, to)}
                disabled={!onTick}
                hitSlop={{ top: 6, bottom: 6, left: 12, right: 8 }}
                onPress={() => onTick?.(from)}
                style={styles.mark}>
                <View style={[styles.box, done && styles.ticked]}>
                  {done && <Tick color={colors.onAccent} />}
                </View>
              </Pressable>
            ) : kind === 'bullet' ? (
              <View style={styles.mark}>
                <View style={styles.dot} />
              </View>
            ) : (
              <AppText tone="textMuted" style={styles.number}>
                {text.slice(from, words).trim()}
              </AppText>
            )}
            <AppText
              tone={done ? 'textMuted' : 'text'}
              selectable={!onWords}
              style={[styles.words, done && styles.strike]}>
              {inside}
            </AppText>
          </View>
        );
      default:
        return some.every((line) => line.to === line.from) ? (
          <View key={key} style={{ height: some.length * styles.gap.height }} />
        ) : (
          <AppText key={key} ref={ref} accessibilityRole="text" selectable={!onWords}>
            {inside}
          </AppText>
        );
    }
  });
}

/** The tick in a box, drawn in dots. */
const Tick = ({ color }: { color: string }) => (
  <Svg width={13} height={12} viewBox="0 0 11 10">
    <Path
      fill={color}
      d="M9 1h2v1h-2zM8 2h2v1h-2zM7 3h2v1h-2zM0 4h2v1h-2zM6 4h2v1h-2zM1 5h2v1h-2zM5 5h2v1h-2zM2 6h4v1h-4zM3 7h2v1h-2z"
    />
  </Svg>
);

/** One pixel of the pixel font, at the size of ordinary words. */
export const boldShift = 16 / 12;

const makeStyles = ({ colors, type }: Theme) =>
  StyleSheet.create({
    // The pixel font has no bold, so its letters are drawn twice, one pixel apart.
    bold: {
      textShadowColor: colors.text,
      textShadowOffset: { width: boldShift, height: 0 },
      textShadowRadius: 0.01,
    },
    strike: { textDecorationLine: 'line-through' },
    code: { backgroundColor: colors.surfaceRaised, color: colors.onSurfaceRaised },
    marked: { backgroundColor: colors.unresolved, color: colors.onUnresolved },
    link: { color: colors.link, textDecorationLine: 'underline' },
    unknown: { color: colors.textMuted, textDecorationLine: 'underline' },
    now: { color: colors.onSelected, backgroundColor: colors.selected },
    nowInside: {
      color: colors.onSelected,
      backgroundColor: colors.selected,
      textShadowColor: colors.onSelected,
    },
    // The other way around than the sentence, and as wide, so no line breaks anew while it moves on.
    lit: {
      color: colors.selected,
      backgroundColor: colors.onSelected,
      textShadowColor: colors.selected,
    },
    gap: { height: Math.round(type.body.lineHeight / 2) },
    heading: { paddingTop: space.sm },
    block: { backgroundColor: colors.surfaceRaised, paddingHorizontal: space.sm },
    quote: { borderLeftWidth: 4, borderColor: colors.accent, paddingLeft: space.md },
    rule: {
      height: borderWidth,
      marginVertical: (type.body.lineHeight - borderWidth) / 2,
      backgroundColor: colors.panelLine,
    },
    item: { flexDirection: 'row', gap: 10, paddingVertical: 2 },
    mark: {
      width: 20,
      minHeight: type.body.lineHeight,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'flex-start',
    },
    box: {
      width: 20,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.box,
    },
    ticked: { borderColor: colors.accent, backgroundColor: colors.accent },
    dot: { width: 6, height: 6, backgroundColor: colors.accent },
    number: { minWidth: 20, textAlign: 'right' },
    words: { flex: 1 },
  });
