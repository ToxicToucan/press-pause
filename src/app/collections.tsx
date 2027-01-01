/** All collections, in their order. */

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { ArrangeSlot, useArranging } from '@/components/touch/arrange';
import { BackLink } from '@/components/tabs/back-link';
import { HoldContext } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { CollectionMark } from '@/components/library/collection-mark';
import { useKeptPlace } from '@/components/page/keep-scroll-place';
import { LinkRow } from '@/components/ui/link-row';
import { Menu } from '@/components/ui/menu';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useBin } from '@/components/touch/trash-bin';
import { useUndo } from '@/components/ui/undo';
import { placeId } from '@/domain/basics/boxes';
import type { Collection } from '@/domain/games/collection';
import { moveBy } from '@/domain/games/library';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useCollections } from '@/state/records';
import { space, useTheme } from '@/theme';

const open = (id: string) => router.push({ pathname: '/collection', params: { id } });

/** The player's own lists of games, in the order they are shown everywhere. */
export default function CollectionsScreen() {
  const { collections: journal } = useJournal();
  const collections = useCollections();
  const offerUndo = useUndo();
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const [held, setHeld] = useState<Collection | null>(null);
  const { scroller, place, remember } = useKeptPlace();
  const order = (collections ?? []).map(({ id }) => id);
  // Everything here saves at once, so a failure shows in one line above the list.
  const attempt = (action: Promise<unknown>) => {
    setFailed(false);
    return action.catch(() => setFailed(true));
  };
  const remove = ({ id, name }: Collection) =>
    attempt(
      journal
        .remove(id)
        .then(() =>
          offerUndo(`Deleted ${name}. Its games are still in your library`, () => journal.restore(id)),
        ),
    );
  const bin = useBin();
  // Holding a line lifts it. It can be dropped elsewhere in the list or on the bin.
  const arranger = useArranging({
    scroller,
    place,
    what: 'lines',
    order: order.join(),
    onDrop: (id, spot) => {
      const next = placeId(order, id, spot);
      if (next.join() === order.join()) return false;
      const name = collections?.find((one) => one.id === id)?.name ?? '';
      void attempt(
        journal.arrange(next).then(() => offerUndo(`Moved ${name}`, () => journal.arrange(order))),
      );
      return true;
    },
    bin,
    toBin: (id) => {
      const collection = collections?.find((one) => one.id === id);
      return collection ? { label: 'Delete', onDrop: () => void remove(collection) } : null;
    },
  });
  const lift = (collection: Collection) => {
    buzz('hold');
    arranger.lift(collection.id, () => setHeld(collection));
  };

  return (
    <Screen
      scroller={scroller}
      locked={arranger.isLocked}
      bin={bin}
      onScroll={({ nativeEvent }) => remember(nativeEvent.contentOffset.y)}>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Collections</AppText>
      <Panel main list={collections?.length} label="Your collections">
        <AppText variant="small">
          Name them anything. A game can be in as many as you like. Each one is a bookcase on Home, and is in
          View there, under Show.
        </AppText>
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        {collections?.map((collection, index) => {
          const { id, name, emoji, gameIds } = collection;
          return (
            <ArrangeSlot key={id} id={id} arranger={arranger}>
              <HoldContext value={() => lift(collection)}>
                <View style={[styles.row, arranger.heldId === id && { backgroundColor: colors.surface }]}>
                  <View style={styles.name}>
                    <LinkRow
                      label={name}
                      value={String(gameIds.length)}
                      picture={<CollectionMark emoji={emoji} />}
                      onPress={() => open(id)}
                    />
                  </View>
                  {collections.length > 1 && (
                    <>
                      <Button
                        label="▲"
                        kind="quiet"
                        small
                        disabled={index === 0}
                        accessibilityLabel={`Move ${name} up`}
                        onPress={() => attempt(journal.arrange(moveBy(order, id, -1)))}
                      />
                      <Button
                        label="▼"
                        kind="quiet"
                        small
                        disabled={index === collections.length - 1}
                        accessibilityLabel={`Move ${name} down`}
                        onPress={() => attempt(journal.arrange(moveBy(order, id, 1)))}
                      />
                    </>
                  )}
                </View>
              </HoldContext>
            </ArrangeSlot>
          );
        })}
        <Button label="New collection" kind="quiet" onPress={() => router.push('/collection')} />
      </Panel>
      {held && (
        <Menu
          title={held.name}
          onClose={() => setHeld(null)}
          items={[
            { label: 'Edit', onPress: () => open(held.id) },
            { label: 'Delete', onPress: () => void remove(held) },
          ]}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
});
