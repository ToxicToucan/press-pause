import { router, usePathname } from 'expo-router';
import { createContext, use, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { mainPages } from '@/config/main-tabs';
import type { Collection } from '@/domain/collection';
import { playStates, type Game, type PlayState } from '@/domain/game';
import { countGames } from '@/domain/year';
import { buzz } from '@/state/feel';
import { useJournal } from '@/state/journal-provider';
import type { ManyChange, TakeBack } from '@/storage/many';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { CheckBox, CheckRow } from './check-row';
import { Chip, Chips } from './chip';
import { Cover } from './cover';
import { Menu } from './menu';
import { StatusChoices } from './status-menu';
import { StatusTag } from './status-tag';
import { useRaisedUndo, useUndo } from './undo';

type Picks = { ids: ReadonlySet<string>; toggle: (id: string) => void };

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

/** Which games are picked, and everything that can be done to them. `shown` is what the page lists now. */
export function usePicking(games: Game[] | undefined, shown: Game[], collections: Collection[] | undefined) {
  const { many } = useJournal();
  const offer = useUndo();
  const path = usePathname();
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  const [menu, setMenu] = useState<'main' | 'collections' | null>(null);
  const [barHeight, setBarHeight] = useState(0);
  const isOn = ids !== null;
  useRaisedUndo(isOn ? barHeight : 0);

  // The other tabs are other work. A page on top of this one comes back to the same picks.
  const isElsewhere = path !== '/' && mainPages.includes(path);
  if (isOn && isElsewhere) setIds(null);

  const context = useMemo<Picks | null>(
    () =>
      ids && {
        ids,
        toggle: (id) => {
          const next = new Set(ids);
          if (!next.delete(id)) next.add(id);
          setIds(next);
        },
      },
    [ids],
  );
  // In the order of the page, so they line up in Up next as they stand there. The rest comes after.
  const listed = shown.filter(({ id }) => ids?.has(id));
  const unlisted = (games ?? []).filter(({ id }) => ids?.has(id) && !shown.some((game) => game.id === id));
  const picked = [...listed, ...unlisted];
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
    bar: (sides: StyleProp<ViewStyle>) => (
      <SelectBar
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
          <ManyCollections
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
      <Chips>
        <Chip
          role="checkbox"
          label="Favorite"
          mark={<StatusTag state="favorite" size={20} />}
          selected={isFavorite}
          onPress={() => {
            onClose();
            on.onFavorite(!isFavorite);
          }}
        />
        <Chip
          role="checkbox"
          label="Up next"
          mark={<StatusTag state="upNext" size={20} />}
          selected={isQueued}
          onPress={() => {
            onClose();
            on.onQueue(!isQueued);
          }}
        />
      </Chips>
    </Menu>
  );
}

type CollectionsProps = {
  games: Game[];
  collections: Collection[];
  onSave: (changes: ReadonlyMap<string, boolean>) => void;
  onNew: () => void;
  onClose: () => void;
};

/** A tick means that all of them are in it. Only what was tapped is saved, so the rest stays as it is. */
function ManyCollections({ games, collections, onSave, onNew, onClose }: CollectionsProps) {
  const [changes, setChanges] = useState<ReadonlyMap<string, boolean>>(new Map());
  return (
    <Menu title="Collections" onClose={onClose}>
      <AppText variant="small">For {countGames(games.length)}</AppText>
      <View>
        {collections.map(({ id, name, gameIds }) => {
          const has = games.filter((game) => gameIds.includes(game.id)).length;
          const isMixed = has > 0 && has < games.length && !changes.has(id);
          const checked = changes.get(id) ?? has === games.length;
          return (
            <CheckRow
              key={id}
              label={name}
              about={isMixed ? `${has} of ${games.length} ${has === 1 ? 'is' : 'are'} in it` : undefined}
              checked={checked}
              onPress={() => setChanges(new Map(changes).set(id, !checked))}
            />
          );
        })}
      </View>
      <Button
        label="New collection"
        kind="quiet"
        small
        // It opens another page, and what is ticked here would be lost.
        disabled={changes.size > 0}
        onPress={() => {
          onClose();
          onNew();
        }}
      />
      {collections.length > 0 && (
        <Button
          label="Save"
          disabled={changes.size === 0}
          onPress={() => {
            onClose();
            onSave(changes);
          }}
        />
      )}
    </Menu>
  );
}

type BarProps = {
  count: number;
  sides: StyleProp<ViewStyle>;
  onHeight: (height: number) => void;
  onPress: () => void;
};

/** Stays under the games, so what can be done with them is always in reach. */
function SelectBar({ count, sides, onHeight, onPress }: BarProps) {
  const themed = useStyles(makeStyles);
  useEffect(() => () => onHeight(0), [onHeight]);
  return (
    <View onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)} style={[themed.bar, sides]}>
      <Button
        label={count === 0 ? 'Tap the games you want' : `Change ${countGames(count)}`}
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
