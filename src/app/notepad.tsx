/** Notepad mode: folders beside a page. */

import { router, useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { useShowKeyboard } from '@/components/writing/note-editor';
import { Bars } from '@/components/notepad/notepad-bars';
import { Drawer, useFolderSwipe } from '@/components/notepad/drawer';
import { PageTop, type PageControls, type PageProps } from '@/components/notepad/page-frame';
import { boxFolder, getLentBox, type LentBox } from '@/components/notepad/lent-text-box';
import { noGame, type Opened, type Unfolded } from '@/components/notepad/open-state';
import { OpenPage } from '@/components/notepad/open-page';
import { Tree } from '@/components/notepad/tree';
import { TreeDragArea, TreeDragger } from '@/components/notepad/tree-drag';
import type { Game } from '@/domain/games/game';
import { inGame, isNoteFolder, pageKey, toPageRef } from '@/domain/writing/notepad';
import { useShortcut } from '@/state/shortcuts';
import { useJournal } from '@/state/journal-context';
import { useJournalQuery } from '@/state/journal-query';
import { useGames } from '@/state/records';
import { lastTab } from '@/state/last-tab';
import type { Journal } from '@/storage/journal';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useLayout, useScreenInsets } from '@/theme/layout';

type Params = {
  /** The game it was opened from, and the tab that was open there. */
  game?: string;
  tab?: string;
  /** Opens this page, as `pageKey` writes it. */
  page?: string;
  /** The text box of the app that goes on here. */
  box?: string;
};

/** The folders take a third of a wide page, so most names fit, and never less than they need. */
const treeWidthIn = (width: number) => Math.min(340, Math.max(264, Math.round(width * 0.34)));
/** From here on the folders stay beside the page. */
const roomForBoth = 640;
/** Beside the folders that lie over the page, the way back to the app stays in reach. */
const cornerWidth = 46 + space.lg + space.sm;

/** Until the app closes: what was unfolded, and the page each game was left on. */
let kept: Unfolded = new Set();
const left = new Map<string, Opened>();

/** Saved as the game and the page. */
const readLast = async ({ settings }: Journal): Promise<Opened | null> => {
  const [gameId, ...rest] = ((await settings.get('notepadPage')) ?? '').split(' ');
  const page = toPageRef(rest.join(' '));
  return page && { gameId: gameId || null, page };
};

/** Notepad mode: the same journal as folders and pages, like other apps for notes. */
export default function NotepadScreen() {
  const params = useLocalSearchParams<Params>();
  const games = useGames();
  const last = useJournalQuery(readLast);
  const styles = useStyles(makeStyles);
  // Only the way in from Home needs the last page. A text box shouldn't wait for it with its keyboard.
  const isKnown = Boolean(params.box || params.page || params.game);
  if (!games || (last === undefined && !isKnown)) return <View style={styles.page} />;
  return <Notepad params={params} games={games} last={last ?? null} />;
}

const folderFor = (tab: string | undefined) =>
  !tab || tab === 'journal' || tab === 'achievement' ? undefined : tab;

/** Where Notepad mode starts, and whether that is a page from last time. */
function startAt(
  { game, tab, page }: Params,
  last: Opened | null,
  box: LentBox | null = null,
): { opened: Opened | null; isOld: boolean } {
  if (box) {
    const { gameId } = box;
    return {
      opened: box.page
        ? { gameId, page: box.page }
        : { gameId, page: null, folder: boxFolder, start: '', key: 0 },
      isOld: false,
    };
  }
  const wanted = toPageRef(page);
  if (wanted) return { opened: { gameId: game ?? null, page: wanted }, isOld: false };
  if (!game) return { opened: last, isOld: true };
  const before = left.get(game);
  return before
    ? { opened: { ...before, folder: folderFor(tab) } as Opened, isOld: true }
    : {
        opened: {
          gameId: game,
          page: { kind: 'notes', id: game },
          folder: folderFor(tab),
        },
        isOld: false,
      };
}

const unfoldFor = ({ game, tab }: Params): string[] => {
  const folder = folderFor(tab);
  return game ? [game, ...(folder ? [inGame(game, folder)] : [])] : [];
};

/**
 * Notepad mode: the folders on one side and one page to write on. On a narrow screen the folders lie over
 * the page and can be swiped away.
 */
function Notepad({ params, games, last }: { params: Params; games: Game[]; last: Opened | null }) {
  const { settings } = useJournal();
  const raiseKeys = useShowKeyboard();
  const navigation = useNavigation();
  const styles = useStyles(makeStyles);
  const { inClockStrip, rail } = useLayout();
  const insets = useScreenInsets();
  const window = useWindowDimensions();
  const width = window.width - insets.left - insets.right;
  const isWide = width >= roomForBoth;
  const treeWidth = treeWidthIn(width);

  // A large text box of the app can be opened here too. It is lent, and goes back with what was written.
  const [box] = useState(() => getLentBox(params.box));
  useEffect(() => () => box?.onBack(), [box]);
  const [start] = useState(() => startAt(params, last, box));
  const [opened, setOpened] = useState(start.opened);
  /** Pages that links were followed from. */
  const [trail, setTrail] = useState<Opened[]>([]);
  const [isOld, setIsOld] = useState(start.isOld);
  const [wasMoved, setWasMoved] = useState(false);
  const [unfolded, setUnfolded] = useState<Unfolded>(() => new Set([...kept, ...unfoldFor(params)]));
  const [columnIsOn, setColumnIsOn] = useState(true);
  const [drawerIsOn, setDrawerIsOn] = useState(!params.page && !box);
  const [controls, setControls] = useState<PageControls | null>(null);
  const nextKey = useRef(0);
  const [dragger] = useState(() => new TreeDragger());

  const show = useCallback((next: Opened | null) => {
    setOpened(next);
    setIsOld(false);
    setWasMoved(true);
    setDrawerIsOn(false);
  }, []);

  // Search opens what it found here.
  const asked = [params.game, params.page].join();
  const [seen, setSeen] = useState(asked);
  if (seen !== asked) {
    setSeen(asked);
    show(startAt(params, last).opened);
    setTrail([]);
    setUnfolded(new Set([...unfolded, ...unfoldFor(params)]));
    // A folder that was just made is something to see.
    if (!params.page) setDrawerIsOn(true);
  }

  useEffect(() => {
    kept = unfolded;
  }, [unfolded]);
  // The page that is open is remembered, so Notepad mode starts there next time.
  const latest = useRef(opened);
  useEffect(() => {
    latest.current = opened;
    if (opened?.page && opened.gameId) left.set(opened.gameId, opened);
  }, [opened]);
  useEffect(
    () => () => {
      const now = latest.current;
      if (!now?.page) return;
      // It only decides where this starts next time.
      settings.set('notepadPage', `${now.gameId ?? ''} ${pageKey(now.page)}`).catch(() => undefined);
    },
    [settings],
  );

  const fold = (key: string) => {
    const next = new Set(unfolded);
    if (!next.delete(key)) next.add(key);
    setUnfolded(next);
  };
  const pick = (next: Opened) => {
    show(next);
    setTrail([]);
  };
  const newNote = (gameId: string | null, folder: string, words = ''): Opened => {
    raiseKeys(folder === 'code' ? null : words);
    return { gameId, page: null, folder, start: words, key: ++nextKey.current };
  };
  const gameId = opened ? opened.gameId : (params.game ?? null);
  const game = games.find(({ id }) => id === gameId);

  // The switch between Notepad and the app. It tries to go to the page the player came from.
  const flip = () => {
    // The page with the box is under this one, and has what was written.
    if (box) {
      if (box.wasOpen) raiseKeys(box.isCode ? null : box.text.slice(0, box.selection.start));
      return router.back();
    }
    // A page may have been opened from a link or from Search, so what is under this one decides.
    const { routes, index } = navigation.getState() ?? { routes: [], index: 0 };
    const under = routes[index - 1];
    const cameFrom =
      under?.name === 'game/[id]/index' ? ((under.params as { id?: string } | undefined)?.id ?? null) : null;
    if (under && (!wasMoved || gameId === cameFrom)) router.back();
    else if (gameId) {
      router.replace({
        pathname: '/game/[id]',
        params: { id: gameId, tab: lastTab(gameId) },
      });
    } else router.dismissTo('/');
  };

  const pageBefore = trail.at(-1);
  // After following a link, Back first goes to the page the link was on.
  const backToPage = pageBefore
    ? () => {
        show(pageBefore);
        setTrail(trail.slice(0, -1));
      }
    : null;
  const leave = () => (router.canGoBack() && !box ? router.back() : flip());

  useShortcut('back', useIsFocused() ? (backToPage ?? leave) : null);

  // What every kind of page gets, so all of them have the same buttons.
  const pageProps: PageProps = {
    corner: (
      <IconButton
        icon="app"
        label="App mode"
        hint={game && wasMoved && !box ? `Shows ${game.title} in the app` : 'Goes back to the app'}
        onPress={flip}
      />
    ),
    onApp: flip,
    onControls: setControls,
    onOpen: (next) => {
      if (opened) setTrail([...trail, opened]);
      show(next);
    },
    onBecome: (next) => {
      // What was opened meanwhile stays.
      if (latest.current === opened) setOpened({ ...next, folder: opened?.folder } as Opened);
    },
    // Beside the clock on iPhone Duo, Back in the strip does this.
    onBack: inClockStrip ? null : backToPage,
    onGone: isOld ? () => setOpened(null) : null,
    onNew: (inside, folder, words) => {
      if (opened) setTrail([...trail, opened]);
      show(newNote(inside, folder, words));
    },
  };

  const folders = (
    <>
      <View style={styles.header}>
        <AppText variant="cardTitle" style={styles.title}>
          Notepad
        </AppText>
        <IconButton
          icon="search"
          label="Search your journal"
          onPress={() => router.push({ pathname: '/search', params: { pad: 'yes' } })}
        />
        {game && (
          <IconButton
            icon="newFolder"
            label={`New folder in ${game.title}`}
            onPress={() =>
              router.push({
                pathname: '/game/[id]/tab-form',
                params: { id: game.id, pad: 'yes' },
              })
            }
          />
        )}
      </View>
      <Tree
        games={games}
        opened={opened}
        unfolded={unfolded}
        onFold={fold}
        onOpen={pick}
        onNew={(inside, folder) => pick(newNote(inside, folder))}
        onFiled={(gameId, entryId, thoughtId) => {
          // It stays open when it was, in its game.
          const now = latest.current;
          if (now?.page?.kind === 'thought' && now.page.id === thoughtId)
            setOpened({ gameId, page: { kind: 'entry', id: entryId } });
        }}
      />
    </>
  );

  const isOnRight = rail === 'left' && inClockStrip;
  const isWriting = controls?.isWriting ?? false;
  const foldersAreOn = isWide ? columnIsOn : drawerIsOn;
  const turnFolders = isWide ? setColumnIsOn : setDrawerIsOn;
  const drawerWidth = width - cornerWidth;
  const swipe = useFolderSwipe({
    isOn: foldersAreOn,
    onTurn: turnFolders,
    isOver: !isWide,
    width: isWide ? treeWidth : drawerWidth,
    from: insets.left,
    to: window.width - insets.right,
    isOnRight: isWide && isOnRight,
    isWriting,
    dragger,
  });
  // Where the switch is on Home too.
  const rowTop = insets.top + space.md;
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <TreeDragArea dragger={dragger} style={styles.fill}>
        <View
          {...swipe.handlers}
          style={[
            styles.fill,
            styles.beside,
            isOnRight && styles.reversed,
            { paddingLeft: insets.left, paddingRight: insets.right },
          ]}>
          {isWide && columnIsOn && (
            <View
              style={[
                styles.column,
                isOnRight ? styles.onRight : styles.onLeft,
                { width: treeWidth, paddingTop: rowTop },
              ]}>
              {folders}
            </View>
          )}
          <View style={[styles.fill, styles.cut]}>
            <View style={[styles.fill, styles.sides, { paddingTop: rowTop }]}>
              {opened ? (
                <OpenPage key={keyOf(opened)} opened={opened} box={box} {...pageProps} />
              ) : (
                <>
                  <PageTop path="" corner={pageProps.corner} />
                  {(isWide || !drawerIsOn) && (
                    <AppText tone="onBackgroundMuted">
                      Pick a page in the folders, or start one with Note.
                    </AppText>
                  )}
                </>
              )}
            </View>
            {swipe.isThere && (
              <Drawer
                isOn={drawerIsOn}
                shown={swipe.shown}
                width={drawerWidth}
                top={rowTop}
                shadeTop={rowTop + 46 + space.sm}
                onClose={() => setDrawerIsOn(false)}>
                {folders}
              </Drawer>
            )}
          </View>
        </View>
      </TreeDragArea>
      {/* The keys need the room, and have a row of buttons of their own. */}
      {(inClockStrip || !isWriting) && (
        <Bars
          foldersAreOn={foldersAreOn}
          onFolders={() => turnFolders(!foldersAreOn)}
          listen={controls?.listen ?? null}
          onBack={backToPage ?? leave}
          onNote={() => {
            const folder = opened?.folder;
            pick(newNote(gameId, gameId && folder && isNoteFolder(folder) ? folder : 'notes'));
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const keyOf = (opened: Opened) =>
  opened.page ? `${opened.gameId ?? noGame} ${pageKey(opened.page)}` : `new ${opened.key}`;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    fill: { flex: 1 },
    // The folders slide away under the side.
    cut: { overflow: 'hidden' },
    beside: { flexDirection: 'row' },
    reversed: { flexDirection: 'row-reverse' },
    sides: { paddingHorizontal: space.lg },
    column: {
      borderColor: colors.panelLine,
      backgroundColor: colors.background,
    },
    onLeft: { borderRightWidth: borderWidth },
    onRight: { borderLeftWidth: borderWidth },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingBottom: space.sm,
    },
    title: { flex: 1 },
  });
