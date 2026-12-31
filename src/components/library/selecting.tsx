/** Selecting many games on Home. */

import { router, usePathname } from 'expo-router';
import { createContext, use, useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { mainPages } from '@/config/main-tabs';
import type { Collection } from '@/domain/games/collection';
import { playStates, type Game, type PlayState } from '@/domain/games/game';
import { countGames } from '@/domain/games/year';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import type { ManyChange, TakeBack } from '@/storage/many-games';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { useBackKey } from '@/components/tabs/back-key';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckBox } from '@/components/ui/check-row';
import { CollectionsMenu } from './collections-menu';
import { Cover } from '@/components/pictures/cover';
import { Menu } from '@/components/ui/menu';
import { MarkChoices, StatusChoices } from './status-menu';
import { useRaisedUndo, useUndo } from '@/components/ui/undo';

type Picks = {
  ids: ReadonlySet<string>;
  /** The same games in the order of the page. */
  games: Game[];
  toggle: (id: string) => void;
};

/** Set around games while several are being picked. */
const PicksContext = createContext<Picks | null>(null);
export const Selecting = PicksContext.Provider;

/** Null unless games are being picked. A tap then picks this one instead of opening it. */
export function useSelecting(id: string) {
  const picks = use(PicksContext);
  if (!picks) return null;
  const isPicked = picks.ids.has(id);
  return {
    isPicked,
    /** Everything that is dragged along with it. */
    together: isPicked ? picks.games : undefined,
    /** For the part that is tapped, in place of what it does otherwise. */
    props: {
      accessibilityRole: 'checkbox' as const,
      accessibilityState: { checked: isPicked },
      'aria-checked': isPicked,
      onPress: () => {
        buzz('pick');
        picks.toggle(id);
      },
    },
  };
}

/** Shows that a swipe turns the chosen game. */
export type SwipeHint = { onShown: () => void; onSwiped: () => void };
/** The one game that was held and let go, so it can be turned. Only one at a time, and Select is for several. */
export type Chosen = { shelf: string; id: string };
const ChosenContext = createContext<{
  chosen: Chosen | null;
  choose: (next: Chosen | null) => void;
  /** Left out when the player has seen it often enough, or never wants to. */
  hint?: SwipeHint;
}>({
  chosen: null,
  choose: () => undefined,
});
export const Choosing = ChosenContext.Provider;
export const useChosen = () => use(ChosenContext);

/** Which games are picked, and everything that can be done to them. `shown` is what the page lists now. */
export function usePicking(games: Game[] | undefined, shown: Game[], collections: Collection[] | undefined) {
  const { many } = useJournal();
  const offer = useUndo();
  const path = usePathname();
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  const [menu, setMenu] = useState<'main' | 'collections' | null>(null);
  const [barHeight, setBarHeight] = useState(0);
  const isOn = ids !== null;
  useBackKey(() => setIds(null), isOn);
  useRaisedUndo(isOn ? barHeight : 0);

  // The other tabs are other work. A page on top of this one comes back to the same picks.
  const isElsewhere = path !== '/' && mainPages.includes(path);
  if (isOn && isElsewhere) setIds(null);

  // In the order of the page, so they line up in Up next as they stand there. The rest comes after.
  const listed = shown.filter(({ id }) => ids?.has(id));
  const unlisted = (games ?? []).filter(({ id }) => ids?.has(id) && !shown.some((game) => game.id === id));
  const picked = [...listed, ...unlisted];
  const context: Picks | null = ids && {
    ids,
    games: picked,
    toggle: (id) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      setIds(next);
    },
  };
  const pickedIds = picked.map(({ id }) => id);
  const count = countGames(picked.length);

  const save = (work: () => Promise<TakeBack>, message: string, then?: () => void) => {
    const attempt = async () => {
      const undo = await work();
      then?.();
      offer(message, undo);
    };
    attempt().catch(() => offer("That didn't save", attempt, 'Try again'));
  };
  const change = (what: ManyChange, message: string, then?: () => void) =>
    save(() => many.change(pickedIds, what), message, then);
  const clear = () => setIds(new Set());

  const set = (some: Game[], on: boolean) => {
    const next = new Set(ids);
    for (const { id } of some) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setIds(next);
  };
  const hasAll = (some: Game[]) => some.length > 0 && some.every(({ id }) => ids?.has(id));

  return {
    isOn,
    context,
    count: picked.length,
    /** How many of them the page doesn't list, such as after Show was changed. */
    elsewhere: unlisted.length,
    start: (id?: string) => setIds(new Set(id === undefined ? [] : [id])),
    stop: () => setIds(null),
    clear,
    hasAll,
    pickAll: (some: Game[]) => set(some, true),
    /** The button on the heading of a shelf. */
    shelfAction: (some: Game[], name: string) => {
      const all = hasAll(some);
      return {
        label: all ? 'None' : 'All',
        about: all ? `Select none in ${name}` : `Select all in ${name}`,
        onPress: () => set(some, !all),
      };
    },
    bar: (sides: StyleProp<ViewStyle>, hint?: string) => (
      <SelectBar
        hint={hint}
        count={picked.length}
        sides={sides}
        onHeight={setBarHeight}
        onPress={() => setMenu('main')}
      />
    ),
    menus: (
      <>
        {menu === 'main' && picked.length > 0 && (
          <ManyMenu
            games={picked}
            onClose={() => setMenu(null)}
            onStatus={(playState) => change({ playState }, `${count}: ${playStates[playState]}`)}
            onFavorite={(favorite) =>
              change(
                { favorite },
                favorite ? `Added ${count} to favorites` : `Removed ${count} from favorites`,
              )
            }
            onQueue={(queued) =>
              change({ queued }, queued ? `Added ${count} to Up next` : `Took ${count} out of Up next`)
            }
            onCollections={() => setMenu('collections')}
            onArchive={(archived) =>
              change({ archived }, archived ? `Archived ${count}` : `Brought back ${count}`, clear)
            }
            onDelete={() => change({ deleted: true }, `Deleted ${count}`, clear)}
          />
        )}
        {menu === 'collections' && picked.length > 0 && (
          <CollectionsMenu
            games={picked}
            collections={collections ?? []}
            onClose={() => setMenu(null)}
            onNew={() => router.push({ pathname: '/collection', params: { games: pickedIds.join() } })}
            onSave={(changes) =>
              save(() => many.collect(pickedIds, changes), `Changed collections for ${count}`)
            }
          />
        )}
      </>
    ),
  };
}

/** Over the corner of a cover. */
export function CornerCheck({ checked }: { checked: boolean }) {
  return (
    <View pointerEvents="none" style={styles.corner}>
      <CheckBox checked={checked} />
    </View>
  );
}

const mostCovers = 5;

/** What is about to change, so nobody has to trust a number. */
function PickedCovers({ games }: { games: Game[] }) {
  const more = games.length - mostCovers;
  return (
    <View
      accessible
      accessibilityLabel={[
        ...games.slice(0, mostCovers).map(({ title }) => title),
        ...(more > 0 ? [`${more} more`] : []),
      ].join(', ')}
      style={styles.covers}>
      {games.slice(0, mostCovers).map((game) => (
        <View key={game.id} style={styles.cover}>
          <Cover game={game} />
        </View>
      ))}
      {more > 0 && <AppText variant="small">+{more}</AppText>}
    </View>
  );
}

type MenuProps = {
  games: Game[];
  onStatus: (state: PlayState) => void;
  onFavorite: (on: boolean) => void;
  onQueue: (on: boolean) => void;
  onCollections: () => void;
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
};

/** The menu of one game, for all that are picked. A choice is on only when it is for every one of them. */
function ManyMenu({ games, onClose, ...on }: MenuProps) {
  const [{ playState }] = games;
  const isFavorite = games.every(({ favorite }) => favorite);
  const isQueued = games.every(({ queuePosition }) => queuePosition !== null);
  const isArchived = games.every(({ archivedAt }) => archivedAt !== null);
  const isSame = games.every((game) => game.playState === playState);
  return (
    <Menu
      title={countGames(games.length)}
      onClose={onClose}
      items={[
        { label: 'Collections', onPress: on.onCollections },
        { label: isArchived ? 'Bring back' : 'Archive', onPress: () => on.onArchive(!isArchived) },
        { label: 'Delete', onPress: on.onDelete },
      ]}>
      <PickedCovers games={games} />
      <StatusChoices
        value={isSame ? playState : null}
        onChange={(state) => {
          onClose();
          if (!isSame || state !== playState) on.onStatus(state);
        }}
      />
      <MarkChoices
        favorite={isFavorite}
        queued={isQueued}
        onFavorite={() => {
          onClose();
          on.onFavorite(!isFavorite);
        }}
        onQueue={() => {
          onClose();
          on.onQueue(!isQueued);
        }}
      />
    </Menu>
  );
}

type BarProps = {
  /** What to do first, while nothing is picked. */
  hint?: string;
  count: number;
  sides: StyleProp<ViewStyle>;
  onHeight: (height: number) => void;
  onPress: () => void;
};

/** Stays under the games, so what can be done with them is always in reach. */
function SelectBar({ hint = 'Tap the games you want', count, sides, onHeight, onPress }: BarProps) {
  const themed = useStyles(makeStyles);
  useEffect(() => () => onHeight(0), [onHeight]);
  return (
    <View onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)} style={[themed.bar, sides]}>
      <Button
        label={count === 0 ? hint : `Change ${countGames(count)}`}
        kind={count === 0 ? 'quiet' : 'primary'}
        disabled={count === 0}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute', top: 6, right: 6 },
  covers: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cover: { width: 38 },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      paddingVertical: 11,
      borderTopWidth: borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.background,
    },
  });
