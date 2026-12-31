/** The folders: a game, its tabs, and the notes in them. */

import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, StyleSheet, View, type FlatListInstance } from 'react-native';

import { personDocument, placeDocument } from '@/domain/writing/document';
import type { Entry } from '@/domain/journal/entry';
import type { Filing } from '@/domain/journal/note-categories';
import type { Game } from '@/domain/games/game';
import type { GameMap } from '@/domain/maps/map';
import {
  folderLabel,
  folderOf,
  foldersOf,
  inFolder,
  inGame,
  inShelfOrder,
  isNoteFolder,
  movesOf,
  pageKey,
  samePage,
  type Folder,
  type PageRef,
  type Records,
} from '@/domain/writing/notepad';
import { personKinds } from '@/domain/world/person';
import type { Place } from '@/domain/world/place';
import type { Script } from '@/domain/writing/script';
import { useJournal } from '@/state/journal-context';
import { useEntries, useMaps, usePageCounts, usePeople, usePlaces, useScript } from '@/state/records';
import type { TakeBack } from '@/storage/many-games';
import { space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { shorten, useEntryActions } from '@/components/journal/entry-actions';
import { useGameMenu } from '@/components/library/game-menu';
import { canFileIn } from '@/domain/games/tabs';
import { useGameTabs, type GameTabs } from '@/components/game/game-tabs';
import { MapMenu } from '@/components/maps/map-menu';
import type { MenuItem } from '@/components/ui/menu';
import { usePartMoves } from '@/components/scripts/script-tab';
import type { Binning } from '@/components/touch/trash-bin';
import { useMessageHeight, useUndo } from '@/components/ui/undo';
import {
  namePart,
  openMap,
  openTab,
  writeMap,
  writePerson,
  writePlace,
} from '@/components/journal/game-routes';
import { archived, type TreeControls } from './open-state';
import { useHeldMenu, useNamedActions } from './page-menus';
import { useTreeDragger, useTreeSource } from './tree-drag';
import { Row } from './tree-row';
import { Unfiled } from './unfiled';

type Props = TreeControls & { games: Game[] };

/** Every game as a folder, with its tabs as folders in it. */
export function Tree({ games, ...shared }: Props) {
  const counts = usePageCounts();
  const [active, old] = useMemo(() => {
    const sorted = inShelfOrder(games);
    return [sorted.filter((game) => !game.archivedAt), sorted.filter((game) => game.archivedAt)];
  }, [games]);
  const { unfolded, onFold } = shared;
  const menu = useGameMenu();
  // Messages with Undo lie over the last lines, which can then scroll clear of them.
  const covered = useMessageHeight();
  const row = (game: Game, depth: number) => (
    <GameFolder {...shared} game={game} depth={depth} count={counts?.[game.id] ?? 0} onMenu={menu.open} />
  );

  const dragger = useTreeDragger();
  const isHeld = useSyncExternalStore(dragger.subscribe, () => dragger.get().held !== null);
  const list = useRef<FlatListInstance>(null);
  const place = useRef(0);
  useEffect(() => {
    dragger.serve({
      unfold: onFold,
      scrollBy: (distance) =>
        list.current?.scrollToOffset({ offset: Math.max(0, place.current + distance), animated: false }),
    });
  });
  return (
    <View ref={(view) => dragger.setArea(view)} collapsable={false} style={styles.fill}>
      {menu.menu}
      {menu.failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <FlatList
        ref={list}
        // Something on it is under the finger.
        scrollEnabled={!isHeld}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          place.current = nativeEvent.contentOffset.y;
        }}
        data={active}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => row(item, 0)}
        // A folder that opens draws itself again, also when no game changed.
        extraData={shared}
        initialNumToRender={20}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: space.lg + covered }}
        ListFooterComponent={
          <>
            <Unfiled {...shared} games={games} />
            {old.length > 0 && (
              <Row
                depth={0}
                label="Archived"
                count={old.length}
                fold={unfolded.has(archived)}
                line={{ key: archived, gameId: null, folder: null, page: null }}
                onPress={() => onFold(archived)}
              />
            )}
            {unfolded.has(archived) && old.map((game) => <View key={game.id}>{row(game, 1)}</View>)}
          </>
        }
      />
    </View>
  );
}

/** The folder of one game. */
function GameFolder({
  game,
  depth,
  count,
  onMenu,
  ...shared
}: TreeControls & { game: Game; depth: number; count: number; onMenu: (game: Game) => void }) {
  const isOpen = shared.unfolded.has(game.id);
  const { status } = useTheme();
  const { id, title } = game;
  return (
    <>
      <Row
        line={{ key: id, gameId: id, folder: null, page: null }}
        depth={depth}
        label={title}
        count={count}
        fold={isOpen}
        dot={game.playState === 'notStarted' ? null : status[game.playState].fill}
        onPress={() => shared.onFold(id)}
        onHold={() => onMenu(game)}
      />
      {isOpen && <Folders {...shared} game={game} depth={depth + 1} />}
    </>
  );
}

/** What the last line of a folder adds to it. */
const adds: Record<string, string> = {
  todo: '+ To-do',
  person: '+ Character',
  place: '+ Place',
  script: '+ Part',
};

/** The folders of one game. It reads its records, and `GameFolders` only draws once they are all there. */
function Folders({ game, ...shared }: TreeControls & { game: Game; depth: number }) {
  const { id: gameId } = game;
  const entries = useEntries(gameId);
  const people = usePeople(gameId);
  const places = usePlaces(gameId);
  const maps = useMaps(gameId);
  const tabs = useGameTabs(game);
  const page = useScript(gameId);
  if (!entries || !people || !places || !maps || !tabs) return null;
  const records = { entries, people, places, maps };
  return (
    <GameFolders
      {...shared}
      game={game}
      records={records}
      tabs={tabs}
      script={page?.script ?? null}
      scripts={page?.scripts ?? []}
    />
  );
}

type GameFoldersProps = TreeControls & {
  game: Game;
  depth: number;
  records: Records;
  tabs: GameTabs;
  /** The one that is open, and all of them. */
  script: Script | null;
  scripts: Script[];
};

/** The folders of one game, and all that can be done to a page in them without opening it. */
function GameFolders({ game, records, tabs, script, scripts, ...shared }: GameFoldersProps) {
  const { id: gameId, title: gameTitle } = game;
  const { entries, people, places, maps } = records;
  const { own } = tabs;
  const journal = useJournal();
  const offer = useUndo();
  const folders = foldersOf(
    gameId,
    records,
    tabs.order.map(({ id }) => id),
    // The folder is there for the first thing as well.
    [...canFileIn(game, tabs.ids), ...own.map(({ id }) => id)],
    own,
    script?.parts,
  );
  const pagesOf = (folder: string) => folders.find(({ id }) => id === folder)?.pages ?? [];
  const find = <T extends { id: string }>(list: T[], { id }: PageRef) => list.find((one) => one.id === id);

  const parts = usePartMoves(script);
  const persons = useNamedActions(gameId, 'person');
  const areas = useNamedActions(gameId, 'place');
  const held = useHeldMenu();
  const [map, setMap] = useState<GameMap | null>(null);

  /** Says what happened once it is saved. */
  const save = async (work: () => Promise<TakeBack>, message: string): Promise<void> => {
    try {
      offer(message, await work());
    } catch {
      offer("That didn't save", () => save(work, message), 'Try again');
    }
  };
  const arrange = (entry: Entry, order: string[], filing?: Filing) =>
    void save(
      () => journal.entries.arrange(entry.id, order, filing),
      `Moved “${shorten(entry.text, filing ? 24 : 40)}”${filing ? ` to ${folderLabel(folderOf(filing, own), own)}` : ''}`,
    );
  const putInside = (place: Place, inside: string | null) =>
    void save(
      async () => {
        await journal.places.move(place.id, inside);
        return () => journal.places.move(place.id, place.parentId);
      },
      inside
        ? `Moved ${place.name} into ${places.find(({ id }) => id === inside)?.name}`
        : `Moved ${place.name} out`,
    );
  const removeMap = ({ id, name }: GameMap) =>
    void save(async () => {
      await journal.maps.remove(id);
      return () => journal.maps.restore(id);
    }, `Deleted ${name}`);

  /** Up and down, for the menu and for VoiceOver. */
  const stepsOf = (folder: string, page: PageRef): MenuItem[] =>
    movesOf(pagesOf(folder), page).map(({ label, order }) => ({
      label,
      onPress: () => {
        const entry = page.kind === 'entry' && find(entries, page);
        const part = page.kind === 'script' && find(script?.parts ?? [], page);
        if (entry) arrange(entry, order);
        else if (part) parts.move(part, order);
      },
    }));
  const actions = useEntryActions(entries, true, (entry) =>
    stepsOf(folderOf(entry, own), { kind: 'entry', id: entry.id }),
  );

  /** Opens the menu that fits the kind of page. */
  const openMenu = (folder: string, page: PageRef) => {
    const { kind } = page;
    if (kind === 'entry') return actions.hold(find(entries, page) ?? null);
    if (kind === 'map') return setMap(find(maps, page) ?? null);
    if (kind === 'person') {
      const person = find(people, page);
      if (!person) return;
      held.open({
        title: person.name,
        items: persons.itemsFor(person),
        file: personDocument(person, `${gameTitle} · ${personKinds[person.kind]}`),
        leavesOut: person.hidden.length > 0,
      });
    }
    if (kind === 'place') {
      const place = find(places, page);
      if (!place) return;
      held.open({
        title: place.name,
        items: areas.itemsFor(place),
        file: placeDocument(place, places, gameTitle),
        leavesOut: place.hidden.length > 0,
      });
    }
    const part = kind === 'script' && find(script?.parts ?? [], page);
    if (part) {
      held.open({
        title: part.title,
        items: [
          { label: 'Rename', onPress: () => namePart(gameId, part.id) },
          ...stepsOf(folder, page),
          { label: 'Remove this part', onPress: () => parts.remove(part) },
        ],
      });
    }
  };

  const binning = (page: PageRef): Binning | null => {
    const { kind } = page;
    const entry = kind === 'entry' && find(entries, page);
    if (entry) return { label: 'Delete', onDrop: () => void actions.remove(entry) };
    const person = kind === 'person' && find(people, page);
    if (person) return { label: 'Delete', onDrop: () => void persons.remove(person) };
    const place = kind === 'place' && find(places, page);
    if (place) return { label: 'Delete', onDrop: () => void areas.remove(place) };
    const picture = kind === 'map' && find(maps, page);
    if (picture) return { label: 'Delete', onDrop: () => removeMap(picture) };
    const part = kind === 'script' && find(script?.parts ?? [], page);
    return part ? { label: 'Remove', onDrop: () => parts.remove(part) } : null;
  };

  useTreeSource(
    gameId,
    {
      around: { entries, places, folders, own },
      onDrop: ({ folder, page }, landing) => {
        if (!page || folder === null) return false;
        if (landing.does === 'orderParts') {
          const part = find(script?.parts ?? [], page);
          return part ? parts.move(part, landing.order) : false;
        }
        if (landing.does === 'putInside') {
          const place = find(places, page);
          if (place) putInside(place, landing.placeId);
          return Boolean(place);
        }
        const entry = find(entries, page);
        if (landing.does !== 'arrange' || !entry) return false;
        const now = pagesOf(folder).flatMap(({ kind, id }) => (kind === 'entry' ? [id] : []));
        if (!landing.filing && now.join() === landing.order.join()) return false;
        arrange(entry, landing.order, landing.filing);
        return true;
      },
      onStay: ({ folder, page }) => page && folder !== null && openMenu(folder, page),
      toBin: ({ page }) => page && binning(page),
    },
    folders.map(({ id, pages }) => `${id}:${pages.map((page) => pageKey(page)).join()}`).join(' '),
  );

  /** A menu for folders the player made. The others have none. */
  const holdFolder = ({ id, label }: Folder) => {
    const tab = own.find((one) => one.id === id);
    if (!tab) return undefined;
    const remove = () =>
      void save(async () => {
        await journal.ownTabs.remove(id);
        return () => journal.ownTabs.restore(id);
      }, `Deleted the ${label} folder. What was in it stays in Journal`);
    return () =>
      held.open({
        title: label,
        items: [
          {
            label: 'Change name or emoji',
            onPress: () =>
              router.push({
                pathname: '/game/[id]/tab-form',
                params: { id: gameId, tab: id, pad: 'yes' },
              }),
          },
          { label: 'Delete', onPress: remove },
        ],
      });
  };

  return (
    <>
      {folders.map((folder) => (
        <InnerFolder
          key={folder.id}
          {...shared}
          gameId={gameId}
          folder={folder}
          others={folder.id === 'script' ? scripts.filter(({ id }) => id !== script?.id) : []}
          onHold={holdFolder(folder)}
          onMenu={(page) => openMenu(folder.id, page)}
          stepsOf={(page) => stepsOf(folder.id, page)}
        />
      ))}
      {actions.menu}
      {held.menu}
      {map && <MapMenu map={map} onClose={() => setMap(null)} />}
    </>
  );
}

/** A folder with more than this shows the rest when asked, so opening one is quick. */
const shownAtFirst = 60;

type InnerProps = TreeControls & {
  gameId: string;
  folder: Folder;
  depth: number;
  /** The other scripts of the game, whose parts show once they are open. */
  others: Script[];
  /** For the folders the player made. */
  onHold?: () => void;
  onMenu: (page: PageRef) => void;
  /** What moves a page among the others. */
  stepsOf: (page: PageRef) => MenuItem[];
};

/** One folder of a game, such as Notes or Places, with its pages when it is unfolded. */
function InnerFolder({
  gameId,
  folder: { id, label, pages },
  depth,
  opened,
  unfolded,
  onFold,
  onOpen,
  onNew,
  onHold,
  onMenu,
  stepsOf,
  others,
}: InnerProps) {
  const { scripts } = useJournal();
  const offer = useUndo();
  /** Its first part leads to all of it. */
  const openScript = ({ id: script, parts: [first] }: Script) => {
    if (first) onOpen({ gameId, page: { kind: 'script', id: first.id }, folder: id });
    else scripts.open(script).catch(() => offer("That didn't save", () => scripts.open(script), 'Try again'));
  };
  const [showAll, setShowAll] = useState(false);
  const key = inGame(gameId, id);
  const isOpen = unfolded.has(key);
  const shown = showAll ? pages : pages.slice(0, shownAtFirst);
  const line = { gameId, folder: id, page: null };
  // Each kind of page begins in its own form. Only plain notes begin right here.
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
      <Row
        line={{ ...line, key }}
        depth={depth}
        label={label}
        count={pages.length}
        fold={isOpen}
        onPress={() => onFold(key)}
        onHold={onHold}
      />
      {isOpen && (
        <>
          {shown.map((page) => (
            <Row
              key={pageKey(page)}
              line={{ ...line, key: inFolder(key, page), page }}
              depth={depth + 1 + Math.min(page.depth, 3)}
              label={page.title}
              isDone={page.isDone}
              isMap={page.kind === 'map'}
              isNow={opened?.gameId === gameId && samePage(opened.page, page)}
              // The free page of a game is always there, and always first.
              canMove={page.kind !== 'notes'}
              moves={page.kind === 'notes' ? undefined : stepsOf(page)}
              onMenu={() => onMenu(page)}
              onPress={() =>
                // A map is a picture and has a page of its own.
                page.kind === 'map' ? openMap(gameId, page.id) : onOpen({ gameId, page, folder: id })
              }
            />
          ))}
          {shown.length < pages.length && (
            <Row
              line={{ ...line, key: `${key}/all`, isLast: true }}
              depth={depth + 1}
              label={`Show all ${pages.length}`}
              isAction
              onPress={() => setShowAll(true)}
            />
          )}
          {id === 'place' && (
            <Row
              line={{ ...line, key: `${key}/map`, isLast: true }}
              depth={depth + 1}
              label="+ Map"
              isAction
              onPress={() => writeMap(gameId)}
            />
          )}
          {(isNoteFolder(id) || id in adds) && (
            <Row
              line={{ ...line, key: `${key}/add`, isLast: true }}
              depth={depth + 1}
              label={id === 'script' && pages.length === 0 ? '+ Script' : (adds[id] ?? '+ Note')}
              about={label}
              isAction
              onPress={add}
            />
          )}
          {others.map((script) => (
            <Row
              key={script.id}
              line={{ ...line, key: `${key}/${script.id}`, isLast: true }}
              depth={depth + 1}
              label={`Open ${script.name}`}
              isAction
              onPress={() => openScript(script)}
            />
          ))}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
