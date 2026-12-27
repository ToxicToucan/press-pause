import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Game } from '@/domain/game';
import { titleOf } from '@/domain/markdown';
import { foldersOf, inShelfOrder, isNoteFolder, samePage, type Folder } from '@/domain/notepad';
import { useEntries, useInbox, useMaps, usePageCounts, usePeople, usePlaces, useScript } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '../app-text';
import { useGameTabs } from '../game-tabs';
import { namePart, openMap, openTab, writeMap, writePerson, writePlace } from '../world-links';
import { archived, inGame, noGame, type Opened, type Unfolded } from './opened';

type Shared = {
  opened: Opened | null;
  unfolded: Unfolded;
  onFold: (key: string) => void;
  onOpen: (next: Opened) => void;
  /** Starts a note in that folder. */
  onNew: (gameId: string | null, folder: string) => void;
};

type Props = Shared & { games: Game[] };

/** Every game as a folder, with its tabs as folders in it. */
export function Tree({ games, ...shared }: Props) {
  const counts = usePageCounts();
  const [active, old] = useMemo(() => {
    const sorted = inShelfOrder(games);
    return [sorted.filter((game) => !game.archivedAt), sorted.filter((game) => game.archivedAt)];
  }, [games]);
  const { unfolded, onFold } = shared;
  const row = (game: Game, depth: number) => (
    <GameFolder {...shared} game={game} depth={depth} count={counts?.[game.id] ?? 0} />
  );
  return (
    <FlatList
      data={active}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => row(item, 0)}
      // A folder that opens draws itself again, also when no game changed.
      extraData={shared}
      initialNumToRender={20}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.list}
      ListFooterComponent={
        <>
          <Unfiled {...shared} />
          {old.length > 0 && (
            <Row
              depth={0}
              label="Archived"
              count={old.length}
              fold={unfolded.has(archived)}
              onPress={() => onFold(archived)}
            />
          )}
          {unfolded.has(archived) && old.map((game) => <View key={game.id}>{row(game, 1)}</View>)}
        </>
      }
    />
  );
}

function GameFolder({
  game,
  depth,
  count,
  ...shared
}: Shared & { game: Game; depth: number; count: number }) {
  const isOpen = shared.unfolded.has(game.id);
  const { status } = useTheme();
  return (
    <>
      <Row
        depth={depth}
        label={game.title}
        count={count}
        fold={isOpen}
        dot={game.playState === 'notStarted' ? null : status[game.playState].fill}
        onPress={() => shared.onFold(game.id)}
      />
      {isOpen && <Folders {...shared} game={game} depth={depth + 1} />}
    </>
  );
}

/** What the last line of a folder adds to it. */
const adds: Record<string, string> = { todo: '+ To-do', person: '+ Character', place: '+ Place', script: '+ Part' };

function Folders({ game, depth, ...shared }: Shared & { game: Game; depth: number }) {
  const { id: gameId } = game;
  const entries = useEntries(gameId);
  const people = usePeople(gameId);
  const places = usePlaces(gameId);
  const maps = useMaps(gameId);
  const tabs = useGameTabs(game);
  const parts = useScript(gameId)?.script?.parts;
  if (!entries || !people || !places || !maps || !tabs) return null;
  const folders = foldersOf(
    gameId,
    { entries, people, places, maps },
    tabs.order.map(({ id }) => id),
    tabs.all.map(({ id }) => id),
    tabs.own,
    parts,
  );
  return folders.map((folder) => (
    <InnerFolder key={folder.id} {...shared} gameId={gameId} folder={folder} depth={depth} />
  ));
}

/** A folder with more than this shows the rest when asked, so opening one is quick. */
const shownAtFirst = 60;

function InnerFolder({
  gameId,
  folder: { id, label, pages },
  depth,
  opened,
  unfolded,
  onFold,
  onOpen,
  onNew,
}: Shared & { gameId: string; folder: Folder; depth: number }) {
  const [showAll, setShowAll] = useState(false);
  const key = inGame(gameId, id);
  const isOpen = unfolded.has(key);
  const shown = showAll ? pages : pages.slice(0, shownAtFirst);
  const add = () => {
    if (id === 'person') writePerson(gameId);
    else if (id === 'place') writePlace(gameId);
    else if (id === 'script') {
      // Without a script there is one to start first.
      if (pages.length > 0) namePart(gameId);
      else openTab(gameId, 'script');
    } else onNew(gameId, id);
  };
  return (
    <>
      <Row depth={depth} label={label} count={pages.length} fold={isOpen} onPress={() => onFold(key)} />
      {isOpen && (
        <>
          {shown.map((page) => (
            <Row
              key={`${page.kind}/${page.id}`}
              depth={depth + 1 + Math.min(page.depth, 3)}
              label={page.title}
              isDone={page.isDone}
              isMap={page.kind === 'map'}
              isNow={opened?.gameId === gameId && samePage(opened.page, page)}
              onPress={() =>
                // A map is a picture and has a page of its own.
                page.kind === 'map' ? openMap(gameId, page.id) : onOpen({ gameId, page, folder: id })
              }
            />
          ))}
          {shown.length < pages.length && (
            <Row
              depth={depth + 1}
              label={`Show all ${pages.length}`}
              isAction
              onPress={() => setShowAll(true)}
            />
          )}
          {id === 'place' && (
            <Row depth={depth + 1} label="+ Map" isAction onPress={() => writeMap(gameId)} />
          )}
          {(isNoteFolder(id) || id in adds) && (
            <Row depth={depth + 1} label={id === 'script' && pages.length === 0 ? '+ Script' : (adds[id] ?? '+ Note')} about={label} isAction onPress={add} />
          )}
        </>
      )}
    </>
  );
}

/** Notes that were written down before saying which game they are about. */
function Unfiled({ opened, unfolded, onFold, onOpen, onNew }: Shared) {
  const thoughts = useInbox();
  if (!thoughts) return null;
  const isOpen = unfolded.has(noGame);
  return (
    <>
      <Row
        depth={0}
        label="No game yet"
        count={thoughts.length}
        fold={isOpen}
        onPress={() => onFold(noGame)}
      />
      {isOpen && (
        <>
          {thoughts.map(({ id, text }) => (
            <Row
              key={id}
              depth={1}
              label={titleOf(text)}
              isNow={opened?.page?.kind === 'thought' && opened.page.id === id}
              onPress={() => onOpen({ gameId: null, page: { kind: 'thought', id } })}
            />
          ))}
          <Row depth={1} label="+ Note" about="No game yet" isAction onPress={() => onNew(null, 'notes')} />
        </>
      )}
    </>
  );
}

type RowProps = {
  depth: number;
  label: string;
  /** What it belongs to, for VoiceOver, where the lines can't be seen. */
  about?: string;
  count?: number;
  /** Whether a folder is open. Left out for a page. */
  fold?: boolean;
  /** The color of the shelf a game is on. Null is an empty one. */
  dot?: string | null;
  isNow?: boolean;
  isDone?: boolean;
  isMap?: boolean;
  isAction?: boolean;
  onPress: () => void;
};

const arrows = {
  shut: 'M2 0h1v7h-1zM3 1h1v5h-1zM4 2h1v3h-1zM5 3h1v1h-1z',
  open: 'M0 2h7v1h-7zM1 3h5v1h-5zM2 4h3v1h-3zM3 5h1v1h-1z',
};

/** Arrows and lines only, as in other apps with folders. */
function Row({ depth, label, about, count, fold, dot, isNow, isDone, isMap, isAction, onPress }: RowProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const isFolder = fold !== undefined;
  const words = [
    isAction ? label.replace('+ ', 'Add ') : label,
    isAction && about && `in ${about}`,
    isMap && 'map',
    isDone && 'done',
    isFolder && count !== undefined && `${count} ${count === 1 ? 'page' : 'pages'}`,
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={words.filter(Boolean).join(', ')}
      accessibilityState={isFolder ? { expanded: fold } : { selected: Boolean(isNow) }}
      aria-expanded={fold}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {isNow && <View style={styles.now} />}
      {Array.from({ length: depth }, (_, at) => (
        <View key={at} style={styles.step}>
          {!isNow && <View style={styles.line} />}
        </View>
      ))}
      {isFolder && (
        <Svg width={14} height={14} viewBox="0 0 7 7" style={styles.arrow}>
          <Path fill={colors.textMuted} d={fold ? arrows.open : arrows.shut} />
        </Svg>
      )}
      {dot !== undefined && <View style={[styles.dot, { backgroundColor: dot ?? 'transparent' }]} />}
      <AppText
        numberOfLines={1}
        tone={isNow ? 'onAccent' : isAction ? 'link' : isDone ? 'textMuted' : 'text'}
        style={[styles.label, isDone && styles.done]}>
        {label}
      </AppText>
      {isFolder && !fold && count !== undefined && count > 0 && <AppText variant="small">{count}</AppText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({ list: { paddingBottom: space.lg } });

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
    },
    pressed: { opacity: 0.6 },
    now: { position: 'absolute', left: 6, right: 6, top: 3, bottom: 3, backgroundColor: colors.accent },
    step: { width: 14, alignSelf: 'stretch' },
    line: {
      position: 'absolute',
      left: 6,
      top: 0,
      bottom: 0,
      width: borderWidth,
      backgroundColor: colors.panelLine,
    },
    arrow: { flexShrink: 0 },
    dot: { width: 12, height: 12, borderWidth, borderColor: colors.line },
    label: { flex: 1 },
    done: { textDecorationLine: 'line-through' },
  });
