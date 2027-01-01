/** What every page in Notepad mode has around it. */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import type { SharedDocument } from '@/domain/writing/document';
import { toggleTask } from '@/domain/writing/markdown';
import { editBetween, type Selection } from '@/domain/writing/markdown-edit';
import { findTarget, type Target } from '@/domain/writing/notepad';
import { nothingToRead, type Reading } from '@/domain/writing/reading';
import { space } from '@/theme';
import { maxReadingWidth } from '@/theme/layout';

import { AppText } from '@/components/ui/app-text';
import { FormatBar } from '@/components/writing/format-bar';
import { IconButton } from '@/components/ui/icon-button';
import { openUrl } from '@/components/writing/links-in-text';
import { MarkdownText, type MarkdownTaps } from '@/components/writing/markdown';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { NoteEditor, useShowKeyboard, type Editor } from '@/components/writing/note-editor';
import { PageScroll } from '@/components/page/page-scroll';
import { Passages, ReadingHelp, useReading } from '@/components/read/reading';
import { ShareAs, withoutHidden } from '@/components/sharing/share-as';
import { usePageBottom } from '@/components/ui/undo';
import { SmallControls } from '@/components/listen/read-aloud';
import { SlidingText } from '@/components/ui/sliding-text';
import type { Opened } from './open-state';
import { usePageText, type Store } from './page-text';

/** What the buttons outside the page need to know about it. */
export type PageControls = {
  /** Null while there is nothing to read aloud. */
  listen: { isOn: boolean; press: () => void } | null;
  isWriting: boolean;
};

/** What every page is given by the screen around it. */
export type PageProps = {
  /** Ends the row at the top: the way back to the app, and the folders where they have no place. */
  corner: ReactNode;
  /** The same way back, for the bar over the keys. */
  onApp: () => void;
  onControls: (controls: PageControls | null) => void;
  /** Follows a link. The page it is on is one step back. */
  onOpen: (next: Opened) => void;
  /** This page is that one from now on, such as a new note that was saved. */
  onBecome: (next: Opened) => void;
  /** Goes to the page the last link was on. Null without one. */
  onBack: (() => void) | null;
  /** Set for a page from last time, which may be gone since. */
  onGone: (() => void) | null;
  /** Starts a note with that name. */
  onNew: (gameId: string | null, folder: string, start: string) => void;
};

type Props = PageProps & {
  gameId: string | null;
  /** The game and the folder. */
  path: string;
  /** A name that isn't part of the text, such as a character's. */
  title?: string;
  /** Beside the name, such as how long it takes to say. Given what is written now. */
  titleNote?: (text: string) => string;
  /** On an empty page. */
  hint?: string;
  /** What the journal has. */
  text: string;
  store: Store;
  /** What Listen says, and the parts that are only read here. */
  read: (text: string) => Reading;
  targets: Target[] | null;
  isCode?: boolean;
  /** False while the words are hidden. */
  canWrite: boolean;
  /** A new page opens with the keys up. */
  startsWriting?: boolean;
  /** Where the cursor is then. The end, unless it says. */
  startsAt?: number;
  onCursor?: (cursor: Selection) => void;
  /** The words are a form's, which has a Save button. */
  isForm?: boolean;
  /** What the three dots offer next to Share, or what they do instead. */
  menu?: MenuItem[];
  /** What Share makes a file of. Null when it is hidden, and left out where `onMore` has Share. */
  file?: SharedDocument | null;
  leavesOut?: boolean;
  onMore?: () => void;
  /** Between the row at the top and the words. */
  notice?: ReactNode;
  /** In front of the words: the box of a to-do. */
  mark?: ReactNode;
  /** Under the words, for example what links here. */
  children?: ReactNode;
};

type TopProps = {
  path: string;
  corner: ReactNode;
  state?: 'saved' | 'failed' | 'form' | null;
  onBack?: (() => void) | null;
  children?: ReactNode;
};

/** The row over every page: where it is, and the way back to the app in the corner. */
export const PageTop = ({ path, corner, state, onBack, children }: TopProps) => (
  <View style={styles.top}>
    {onBack && <IconButton icon="back" label="The page before" onPress={onBack} />}
    <View style={styles.path}>
      {/* The folder says more than the game, so a long title gives way. */}
      <View style={styles.where}>
        <SlidingText variant="small" style={styles.game}>
          {path.includes(' > ') ? path.slice(0, path.lastIndexOf(' > ')) : path}
        </SlidingText>
        {path.includes(' > ') && (
          <AppText variant="small" numberOfLines={1} style={styles.folder}>
            {/* A plain space at the start of a text isn't drawn everywhere. */}
            {`\u00a0${path.slice(path.lastIndexOf(' > ') + 1)}`}
          </AppText>
        )}
      </View>
      {state && (
        <AppText variant="small" tone={state === 'failed' ? 'danger' : undefined} numberOfLines={1}>
          {state === 'saved' ? 'Saved' : state === 'form' ? 'Save it in the app' : 'Not saved'}
        </AppText>
      )}
    </View>
    {children}
    {corner}
  </View>
);

/** A page: the words, drawn, until a tap in them starts typing there. */
export function PageFrame({
  corner,
  onApp,
  onControls,
  onOpen,
  onBack,
  onNew,
  gameId,
  path,
  title,
  titleNote,
  hint = 'Write anything.',
  text: saved,
  store,
  read,
  targets,
  isCode,
  canWrite,
  startsWriting = false,
  startsAt = saved.length,
  onCursor,
  isForm,
  menu = [],
  file,
  leavesOut,
  onMore,
  notice,
  mark,
  children,
}: Props) {
  const bottom = usePageBottom();
  // A page is either read or written in. Reading shows the Markdown as it is meant, and writing shows its
  // signs.
  const { text, state, isWriting, setIsWriting, write, finish } = usePageText(saved, store, startsWriting);
  const [cursor, setCursor] = useState<Selection>({
    start: startsAt,
    end: startsAt,
  });
  const [menuIsOpen, setMenuIsOpen] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const editor = useRef<Editor>(null);
  const raiseKeys = useShowKeyboard();
  const scroller = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const scroll = useMemo(() => ({ scroller, place: () => offset.current, lock: () => undefined }), []);
  // Reading all of it again at every letter would hold up the next one.
  const words = isWriting ? nothingToRead : read(text);
  const reading = useReading(words);
  const { reader } = reading;

  const moveCursor = (next: Selection) => {
    setCursor(next);
    onCursor?.(next);
  };
  // A tap on a word begins to write right there, and not at the end.
  const startAt = (at: number) => {
    if (!canWrite) return;
    raiseKeys(isCode ? null : text.slice(0, at));
    reader.stop();
    moveCursor({ start: at, end: at });
    setIsWriting(true);
  };
  const canListen = !isWriting && words.statements.length > 0 && reader.state !== 'unavailable';
  // The reader is a new object after each drawing. Whether it is on is what the button outside shows.
  const latest = useRef(reader);
  useEffect(() => {
    latest.current = reader;
  });
  const { isOn } = reader;
  useEffect(() => {
    const press = () => {
      const { isOn: isReading, stop, listen } = latest.current;
      if (isReading) stop();
      else listen();
    };
    onControls({ listen: canListen ? { isOn, press } : null, isWriting });
  }, [onControls, canListen, isWriting, isOn]);
  useEffect(() => () => onControls(null), [onControls]);

  // A link to something that isn't there yet starts it, with that name.
  const openLink = (name: string) => {
    const target = targets && findTarget(targets, name);
    if (target) onOpen({ gameId, page: { kind: target.kind, id: target.id } });
    else if (targets) onNew(gameId, 'notes', name);
  };
  const links: MarkdownTaps = {
    onUrl: openUrl,
    onLink: openLink,
    // While it loads no link looks broken.
    isKnown: targets ? (name) => findTarget(targets, name) !== null : undefined,
  };
  const tick = (from: number) => {
    write(toggleTask(text, from));
    if (!isWriting) void finish();
  };
  // The page itself is one of the passages. The others are what is said around it, such as the title.
  const main = words.passages.find(({ text: one }) => one === text);
  const others = words.passages.filter((passage) => passage !== main);
  const now = reader.isOn ? words.statements[reader.index]?.id : undefined;

  // A page with nothing on it has nothing to share.
  const canShare = file === null || (file && (file.sections.length > 0 || Boolean(text.trim())));
  const items = canShare ? [{ label: 'Share', onPress: () => setIsSharing(true) }, ...menu] : menu;

  return (
    <View style={styles.fill}>
      <PageTop path={path} corner={isWriting ? null : corner} state={isForm ? 'form' : state} onBack={onBack}>
        {(items.length > 0 || onMore) && (
          <IconButton
            icon="dots"
            label="More for this page"
            onPress={() => {
              editor.current?.close();
              if (onMore) onMore();
              else setMenuIsOpen(true);
            }}
          />
        )}
      </PageTop>
      {menuIsOpen && <Menu title="This page" items={items} onClose={() => setMenuIsOpen(false)} />}
      {isSharing && file !== undefined && (
        <ShareAs
          document={file}
          note={leavesOut ? withoutHidden : undefined}
          onClose={() => setIsSharing(false)}
        />
      )}
      {isWriting ? (
        <>
          <View style={[styles.fill, styles.writing]}>
            <NoteEditor
              ref={editor}
              startText={text}
              startAt={Math.min(cursor.start, text.length)}
              label={title ?? 'Note'}
              isPlain={isCode}
              capitalizes={!isCode}
              hint={hint}
              onChange={(next, selection) => {
                moveCursor(selection);
                write(next);
              }}
              onTick={(from) => {
                const edit = editBetween(text, toggleTask(text, from));
                editor.current?.change({ ...edit, selection: cursor });
              }}
              onEnd={() => {
                setIsWriting(false);
                void finish(startsWriting);
              }}
            />
          </View>
          <View style={styles.bar}>
            <FormatBar
              editor={editor}
              text={text}
              selection={cursor}
              targets={targets ?? []}
              gameId={gameId ?? undefined}
              writes={isCode ? 'code' : 'page'}
              flip={{
                icon: 'app',
                label: 'App mode',
                hint: 'Goes back to the app',
                onPress: onApp,
              }}
              isTyping
            />
          </View>
        </>
      ) : (
        <ScrollView
          ref={scroller}
          onScroll={({ nativeEvent }) => {
            offset.current = nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
          style={styles.fill}
          contentContainerStyle={[styles.page, { paddingBottom: bottom }]}>
          <PageScroll value={scroll}>
            <ReadingHelp reader={reader} />
            {notice}
            {title && (
              <View style={styles.title}>
                <AppText variant="cardTitle" style={styles.name}>
                  {title}
                </AppText>
                {titleNote && <AppText variant="small">{titleNote(text)}</AppText>}
              </View>
            )}
            <View style={styles.words}>
              {mark}
              <View style={styles.text}>
                {main ? (
                  <MarkdownText
                    text={text}
                    lines={main.lines}
                    now={now}
                    isCode={isCode}
                    isLarge={isCode}
                    onSentence={
                      reader.isOn
                        ? ({ id }) => {
                            const at = words.statements.findIndex((statement) => statement.id === id);
                            if (at >= 0) reader.playFrom(at);
                          }
                        : undefined
                    }
                    onWords={canWrite ? startAt : undefined}
                    onTick={canWrite ? tick : undefined}
                    {...links}
                  />
                ) : null}
              </View>
            </View>
            {canWrite && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={text.trim() ? 'Write more' : 'Write'}
                onPress={() => startAt(text.length)}
                style={styles.more}>
                {!text.trim() && <AppText tone="textMuted">{hint}</AppText>}
              </Pressable>
            )}
            <Passages {...reading} passages={others} gameId={gameId ?? ''} links={links} />
            {children}
          </PageScroll>
        </ScrollView>
      )}
      {canListen && isOn && (
        <View style={styles.reading}>
          <SmallControls reader={reader} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingBottom: space.sm,
  },
  // Beside the button that started it, and it stays while the page scrolls.
  reading: {
    width: '100%',
    maxWidth: maxReadingWidth,
    alignSelf: 'center',
    paddingVertical: space.sm,
  },
  path: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.md,
  },
  where: { flexDirection: 'row', flexShrink: 1 },
  game: { flexShrink: 1 },
  folder: { flexShrink: 0 },
  // From side to side, as in the app.
  bar: { marginHorizontal: -space.lg },
  writing: {
    paddingTop: space.sm,
    width: '100%',
    maxWidth: maxReadingWidth,
    alignSelf: 'center',
  },
  // As far from the top as while writing, so nothing jumps.
  page: {
    flexGrow: 1,
    gap: space.md,
    paddingTop: space.sm,
    width: '100%',
    maxWidth: maxReadingWidth,
    alignSelf: 'center',
  },
  title: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  name: { flex: 1 },
  words: { flexDirection: 'row' },
  text: { flex: 1 },
  // The empty page under the words starts typing too.
  more: { minHeight: 60, flexGrow: 1 },
});
